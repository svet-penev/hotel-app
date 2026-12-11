import { useEffect, useRef } from "react";
import { data, Form, Link, useNavigation, useRevalidator } from "react-router";
import { listApartments } from "~/lib/apartments.server";
import {
  cancelBooking,
  getBookingByToken,
  getCancellationTerms,
  reconcilePending,
} from "~/lib/bookings.server";
import {
  formatDate,
  formatMoney,
  localeFromPath,
  localePath,
  translator,
  type MessageKey,
} from "~/lib/i18n";
import type { Route } from "./+types/booking";

// The page a guest lands on after paying, and the one linked from their
// confirmation email. The token in the URL is the guest's key to the booking.

export async function loader({ request, params }: Route.LoaderArgs) {
  const locale = localeFromPath(new URL(request.url).pathname);
  const found = await getBookingByToken(params.token);
  if (!found) throw data(translator(locale)("booking.notFound"), { status: 404 });

  const booking = await reconcilePending(found);
  const [apartments, terms] = await Promise.all([
    listApartments(locale, { includeInactive: true }),
    getCancellationTerms(booking),
  ]);
  const apartment = apartments.find((a) => a.id === booking.apartmentId);

  return {
    locale,
    booking: {
      reference: booking.id.slice(0, 8).toUpperCase(),
      status: booking.status,
      checkIn: booking.checkIn,
      checkOut: booking.checkOut,
      guests: booking.guests,
      guestName: booking.guestName,
      guestEmail: booking.guestEmail,
      totalCents: booking.totalCents,
      refundedCents: booking.refundedCents,
    },
    apartment: { name: apartment?.name ?? "", slug: apartment?.slug ?? "" },
    terms,
  };
}

export async function action({ params }: Route.ActionArgs) {
  const booking = await getBookingByToken(params.token);
  if (!booking) throw data("Not found", { status: 404 });

  // The refund is decided here from the policy, never from the form.
  const terms = await getCancellationTerms(booking);
  if (!terms.canCancel) return data({ cancelled: false }, { status: 400 });

  const result = await cancelBooking(booking, terms.refundCents);
  return { cancelled: result.ok };
}

export function meta({ loaderData }: Route.MetaArgs) {
  const t = translator(loaderData?.locale ?? "en");
  return [{ title: t("booking.title") }, { name: "robots", content: "noindex" }];
}

const STATUS_STYLE = {
  pending: "bg-amber-100 text-amber-900",
  confirmed: "bg-emerald-100 text-emerald-900",
  cancelled: "bg-stone-200 text-stone-700",
  expired: "bg-stone-200 text-stone-700",
};

export default function BookingPage({ loaderData, actionData }: Route.ComponentProps) {
  const { locale, booking, apartment, terms } = loaderData;
  const t = translator(locale);
  const navigation = useNavigation();
  const revalidator = useRevalidator();

  // While the payment is being confirmed, check again every few seconds.
  const polls = useRef(0);
  useEffect(() => {
    if (booking.status !== "pending") return;
    const timer = setInterval(() => {
      if (polls.current++ < 20 && revalidator.state === "idle") revalidator.revalidate();
    }, 4000);
    return () => clearInterval(timer);
  }, [booking.status, revalidator]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="heading text-4xl">{t("booking.title")}</h1>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${STATUS_STYLE[booking.status]}`}>
          {t(`booking.status.${booking.status}` as MessageKey)}
        </span>
      </div>

      {actionData?.cancelled && <p className="alert-ok" role="status">{t("cancel.done")}</p>}
      {booking.status === "pending" && <p className="alert-warn" role="status">{t("booking.pendingHelp")}</p>}
      {booking.status === "confirmed" && (
        <p className="alert-ok">{t("booking.confirmedHelp", { email: booking.guestEmail })}</p>
      )}
      {booking.status === "expired" && <p className="alert-warn">{t("booking.expiredHelp")}</p>}

      <dl className="card grid grid-cols-[auto_1fr] gap-x-8 gap-y-3 text-[15px]">
        <dt className="text-stone-500">{t("booking.reference")}</dt>
        <dd className="font-mono font-semibold">{booking.reference}</dd>
        <dt className="text-stone-500">{t("email.apartment")}</dt>
        <dd>
          {apartment.slug ? (
            <Link className="underline" to={localePath(locale, `/apartments/${apartment.slug}`)}>
              {apartment.name}
            </Link>
          ) : (
            apartment.name
          )}
        </dd>
        <dt className="text-stone-500">{t("email.dates")}</dt>
        <dd>{formatDate(booking.checkIn, locale)} – {formatDate(booking.checkOut, locale)}</dd>
        <dt className="text-stone-500">{t("email.guests")}</dt>
        <dd>{booking.guests}</dd>
        <dt className="text-stone-500">{t("quote.total")}</dt>
        <dd className="font-semibold">{formatMoney(booking.totalCents, locale)}</dd>
        {booking.refundedCents > 0 && (
          <>
            <dt className="text-stone-500" />
            <dd>{t("booking.refunded", { amount: formatMoney(booking.refundedCents, locale) })}</dd>
          </>
        )}
      </dl>

      {booking.status === "confirmed" && (
        <section className="card space-y-3">
          <h2 className="heading text-2xl">{t("cancel.title")}</h2>
          {terms.canCancel ? (
            <>
              <p className="text-sm text-stone-700">
                {terms.refundCents > 0
                  ? t("cancel.fullRefund", { amount: formatMoney(terms.refundCents, locale) })
                  : t("cancel.noRefund", { date: formatDate(terms.freeUntil, locale) })}
              </p>
              <details>
                <summary className="btn-secondary cursor-pointer list-none">{t("cancel.title")}</summary>
                <Form method="post" className="mt-3">
                  <button className="btn-danger" type="submit" disabled={navigation.state !== "idle"}>
                    {t("cancel.confirm")}
                  </button>
                </Form>
              </details>
            </>
          ) : (
            <p className="text-sm text-stone-700">{t("cancel.tooLate")}</p>
          )}
        </section>
      )}
    </div>
  );
}
