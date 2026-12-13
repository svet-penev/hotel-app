import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import Stripe from "stripe";
import { bookings, type Locale } from "~/db/schema";
import { getApartmentBySlug, getPricingRules, listApartments, type ApartmentSummary } from "./apartments.server";
import { confirmBooking, holdBooking, releaseBooking } from "./availability";
import { cancellationTerms } from "./cancellation";
import { config, db, freeCancellationDays, getSettings, nowSec } from "./config.server";
import { today } from "./dates";
import type { GuestDetails } from "./guestDetails";
import { sendEmail } from "./email.server";
import { formatDate, formatMoney, localePath, translator } from "./i18n";
import { quote, type Quote, type QuoteError } from "./pricing";

// Stripe requires a Checkout Session to live at least 30 minutes. The hold on
// the dates outlives the session, so a payment made at the last second still
// finds its nights reserved.
const CHECKOUT_MINUTES = 31;
const HOLD_MINUTES = 40;

export type Booking = typeof bookings.$inferSelect;

export function stripe(): Stripe {
  return new Stripe(env.STRIPE_SECRET_KEY, {
    httpClient: Stripe.createFetchHttpClient(),
  });
}

export async function getBookingByToken(token: string): Promise<Booking | undefined> {
  const [row] = await db().select().from(bookings).where(eq(bookings.cancelToken, token));
  return row;
}

export async function getBooking(id: string): Promise<Booking | undefined> {
  const [row] = await db().select().from(bookings).where(eq(bookings.id, id));
  return row;
}

async function apartmentName(apartmentId: number, locale: Locale): Promise<string> {
  const all = await listApartments(locale, { includeInactive: true });
  return all.find((a) => a.id === apartmentId)?.name ?? "";
}

export const manageUrl = (booking: Pick<Booking, "locale" | "cancelToken">) =>
  `${config.siteUrl}${localePath(booking.locale, `/booking/${booking.cancelToken}`)}`;

/** Price a stay for an apartment, including the "not in the past" rule. */
export async function quoteStay(
  apartment: ApartmentSummary,
  stay: { checkIn: string; checkOut: string; guests: number },
): Promise<Quote | QuoteError | { ok: false; error: "past_dates" }> {
  const rules = await getPricingRules(apartment.id);
  const result = quote({ apartment, ...rules, ...stay });
  if (result.ok && stay.checkIn < today()) return { ok: false, error: "past_dates" };
  return result;
}

export interface CheckoutInput {
  slug: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  locale: Locale;
  details: GuestDetails;
}

/**
 * Hold the dates and open a Stripe Checkout Session for them.
 * The price is always computed here, on the server.
 */
export async function startCheckout(
  input: CheckoutInput,
): Promise<
  | { ok: true; url: string }
  | QuoteError
  | { ok: false; error: "past_dates" | "unavailable" | "payment" | "not_found" }
> {
  const apartment = await getApartmentBySlug(input.slug, input.locale);
  if (!apartment || !apartment.active) return { ok: false, error: "not_found" };

  const price = await quoteStay(apartment, input);
  if (!price.ok) return price;

  const booking = {
    id: crypto.randomUUID(),
    apartmentId: apartment.id,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    guests: input.guests,
    guestName: input.guestName,
    guestEmail: input.guestEmail,
    guestPhone: input.guestPhone,
    locale: input.locale,
    totalCents: price.totalCents,
    priceBreakdown: JSON.stringify(price),
    details: input.details,
    holdExpiresAt: nowSec() + HOLD_MINUTES * 60,
    cancelToken: crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", ""),
  };

  const held = await holdBooking(env.DB, booking);
  if (!held.ok) return held;

  try {
    const session = await stripe().checkout.sessions.create({
      mode: "payment",
      locale: input.locale,
      customer_email: input.guestEmail,
      client_reference_id: booking.id,
      metadata: { bookingId: booking.id },
      payment_intent_data: { metadata: { bookingId: booking.id } },
      expires_at: nowSec() + CHECKOUT_MINUTES * 60,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "eur",
            unit_amount: price.totalCents,
            product_data: {
              name: apartment.name,
              description: `${formatDate(input.checkIn, input.locale)} – ${formatDate(
                input.checkOut,
                input.locale,
              )}`,
            },
          },
        },
      ],
      success_url: manageUrl(booking),
      cancel_url: `${config.siteUrl}${localePath(
        input.locale,
        `/apartments/${apartment.slug}`,
      )}?checkIn=${input.checkIn}&checkOut=${input.checkOut}&guests=${input.guests}`,
    });
    if (!session.url) throw new Error("Stripe returned no checkout URL");

    await db()
      .update(bookings)
      .set({ stripeSessionId: session.id })
      .where(eq(bookings.id, booking.id));
    return { ok: true, url: session.url };
  } catch (error) {
    console.error("[checkout] could not create Stripe session", error);
    await releaseBooking(env.DB, booking.id, "expired");
    return { ok: false, error: "payment" };
  }
}

// --- Stripe webhook ---------------------------------------------------------

/** Record a paid Checkout Session. Safe to call repeatedly for the same session. */
async function processPaidSession(session: Stripe.Checkout.Session): Promise<void> {
  const bookingId = session.metadata?.bookingId ?? session.client_reference_id;
  if (!bookingId || session.payment_status !== "paid") return;

  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : (session.payment_intent?.id ?? null);

  const result = await confirmBooking(env.DB, bookingId, {
    stripeSessionId: session.id,
    stripePaymentIntentId: paymentIntentId,
  });
  const booking = await getBooking(bookingId);
  if (!booking) return;

  if (result === "confirmed") {
    await sendConfirmationEmails(booking);
  } else if (result === "needs_refund" && booking.refundedCents < booking.totalCents) {
    // Paid too late and the dates are gone: give the money back.
    const refunded = await refund(booking, booking.totalCents - booking.refundedCents);
    await sendUnavailableEmail(booking, refunded);
  }
}

/**
 * Ask Stripe directly whether a pending booking has been paid. Used when the
 * guest lands back on the site before the webhook has arrived, so they see
 * "confirmed" straight away.
 */
export async function reconcilePending(booking: Booking): Promise<Booking> {
  if (booking.status !== "pending" || !booking.stripeSessionId) return booking;
  try {
    const session = await stripe().checkout.sessions.retrieve(booking.stripeSessionId);
    await processPaidSession(session);
  } catch (error) {
    console.error(`[checkout] could not reconcile booking ${booking.id}`, error);
  }
  return (await getBooking(booking.id)) ?? booking;
}

export async function handleStripeEvent(event: Stripe.Event): Promise<void> {
  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    await processPaidSession(event.data.object);
    return;
  }

  if (event.type === "checkout.session.expired") {
    const session = event.data.object;
    const bookingId = session.metadata?.bookingId ?? session.client_reference_id;
    if (bookingId) await releaseBooking(env.DB, bookingId, "expired");
  }
}

// --- Cancellation and refunds ---------------------------------------------

/**
 * Refund part or all of a booking through Stripe and record it.
 * Returns the amount actually refunded (0 if it failed or nothing to refund).
 */
export async function refund(booking: Booking, amountCents: number): Promise<number> {
  const amount = Math.min(amountCents, booking.totalCents - booking.refundedCents);
  if (amount <= 0 || !booking.stripePaymentIntentId) return 0;
  try {
    await stripe().refunds.create(
      { payment_intent: booking.stripePaymentIntentId, amount },
      // The same refund is never issued twice, even if this request is retried.
      { idempotencyKey: `refund-${booking.id}-${booking.refundedCents}-${amount}` },
    );
  } catch (error) {
    console.error(`[refund] booking ${booking.id} failed`, error);
    return 0;
  }
  await db()
    .update(bookings)
    .set({ refundedCents: booking.refundedCents + amount })
    .where(eq(bookings.id, booking.id));
  return amount;
}

export async function getCancellationTerms(booking: Booking) {
  return cancellationTerms(booking, today(), await freeCancellationDays());
}

/**
 * Cancel a confirmed booking, free its dates and refund `refundCents`.
 * The dates are released first, so a failed refund can be retried from the
 * admin panel without the apartment staying blocked.
 */
export async function cancelBooking(
  booking: Booking,
  refundCents: number,
): Promise<{ ok: boolean; refundedCents: number }> {
  const released = await releaseBooking(env.DB, booking.id, "cancelled");
  if (!released) return { ok: false, refundedCents: 0 };

  const refundedCents = await refund(booking, refundCents);
  const fresh = (await getBooking(booking.id)) ?? booking;
  await sendCancellationEmails(fresh, refundedCents, refundCents);
  return { ok: true, refundedCents };
}

// --- Emails -----------------------------------------------------------------

async function summaryLines(booking: Booking, locale: Locale): Promise<string[]> {
  const t = translator(locale);
  return [
    `${t("booking.reference")}: ${booking.id.slice(0, 8).toUpperCase()}`,
    `${t("email.apartment")}: ${await apartmentName(booking.apartmentId, locale)}`,
    `${t("email.dates")}: ${formatDate(booking.checkIn, locale)} – ${formatDate(booking.checkOut, locale)}`,
    `${t("email.guests")}: ${booking.guests}`,
    `${t("email.total")}: ${formatMoney(booking.totalCents, locale)}`,
  ];
}

async function notifyOwner(subject: string, booking: Booking, extra: string[] = []) {
  const { owner_email } = await getSettings();
  if (!owner_email) return;
  await sendEmail({
    to: owner_email,
    subject,
    lines: [
      ...(await summaryLines(booking, "bg")),
      `Гост: ${booking.guestName}, ${booking.guestEmail} ${booking.guestPhone}`.trim(),
      ...extra,
      "",
      `${config.siteUrl}/admin/bookings/${booking.id}`,
    ],
  });
}

async function sendConfirmationEmails(booking: Booking) {
  const t = translator(booking.locale);
  const name = await apartmentName(booking.apartmentId, booking.locale);
  const days = await freeCancellationDays();
  await sendEmail({
    to: booking.guestEmail,
    subject: t("email.confirmed.subject", {
      apartment: name,
      checkIn: formatDate(booking.checkIn, booking.locale),
    }),
    lines: [
      t("email.confirmed.intro", { name: booking.guestName }),
      "",
      ...(await summaryLines(booking, booking.locale)),
      "",
      t("terms.cancellation", { days }),
      t("email.manage"),
      manageUrl(booking),
    ],
  });
  await notifyOwner(`Нова резервация: ${name}, ${booking.checkIn}`, booking);
}

async function sendCancellationEmails(booking: Booking, refundedCents: number, owedCents: number) {
  const t = translator(booking.locale);
  const name = await apartmentName(booking.apartmentId, booking.locale);
  await sendEmail({
    to: booking.guestEmail,
    subject: t("email.cancelled.subject", {
      apartment: name,
      checkIn: formatDate(booking.checkIn, booking.locale),
    }),
    lines: [
      t("email.cancelled.intro"),
      "",
      ...(await summaryLines(booking, booking.locale)),
      "",
      owedCents > 0
        ? t("email.refund", { amount: formatMoney(owedCents, booking.locale) })
        : t("email.noRefund"),
    ],
  });
  await notifyOwner(`Отказана резервация: ${name}, ${booking.checkIn}`, booking, [
    `Възстановена сума: ${formatMoney(refundedCents, "bg")}`,
    ...(refundedCents < owedCents
      ? [
          `ВНИМАНИЕ: дължат се ${formatMoney(owedCents, "bg")}, но възстановяването през Stripe не успя. Направете го от админ панела.`,
        ]
      : []),
  ]);
}

async function sendUnavailableEmail(booking: Booking, refundedCents: number) {
  const t = translator(booking.locale);
  const name = await apartmentName(booking.apartmentId, booking.locale);
  await sendEmail({
    to: booking.guestEmail,
    subject: t("email.unavailable.subject", { apartment: name }),
    lines: [
      t("email.unavailable.intro", { amount: formatMoney(booking.totalCents, booking.locale) }),
      "",
      ...(await summaryLines(booking, booking.locale)),
    ],
  });
  await notifyOwner(`Закъсняло плащане е върнато: ${name}, ${booking.checkIn}`, booking, [
    refundedCents >= booking.totalCents
      ? `Сумата ${formatMoney(refundedCents, "bg")} е възстановена автоматично.`
      : `ВНИМАНИЕ: автоматичното възстановяване не успя. Върнете ${formatMoney(booking.totalCents, "bg")} от админ панела.`,
  ]);
}
