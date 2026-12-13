import { env } from "cloudflare:workers";
import { data, Form, Link, redirect, useNavigation } from "react-router";
import { AvailabilityCalendar } from "~/components/AvailabilityCalendar";
import { DropPanel } from "~/components/DropPanel";
import { DateRangeFields } from "~/components/DateField";
import { GuestDetailsFields } from "~/components/GuestDetailsFields";
import { GuestsField } from "~/components/GuestsField";
import { RegisterCard } from "~/components/RegisterCard";
import { amenityIcon, Icon } from "~/components/Icon";
import { Ornament } from "~/components/Ornament";
import { getApartmentBySlug, photoUrl } from "~/lib/apartments.server";
import { getOccupiedNights } from "~/lib/availability";
import { quoteStay, startCheckout } from "~/lib/bookings.server";
import { freeCancellationDays } from "~/lib/config.server";
import { clampGuests, MAX_GUESTS } from "~/lib/guests";
import { fullName, parseGuestDetails } from "~/lib/guestDetails";
import { addDays, isValidDate, today } from "~/lib/dates";
import {
  formatDate,
  formatMoney,
  localeFromPath,
  localePath,
  translator,
  type MessageKey,
} from "~/lib/i18n";
import { alternateLinks } from "~/lib/seo";
import type { Route } from "./+types/apartment";

const CALENDAR_MONTHS = 12;
// Amenity badges cycle through the pop colours
const AMENITY_COLOURS = ["bg-mustard text-ink", "bg-teal text-paper", "bg-rose text-paper", "bg-sage text-paper", "bg-brand-500 text-paper"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function loader({ request, params }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const locale = localeFromPath(url.pathname);
  const apartment = await getApartmentBySlug(params.slug, locale);
  if (!apartment || !apartment.active) throw data("Not found", { status: 404 });

  const todayDate = today();
  const rawIn = url.searchParams.get("checkIn") ?? "";
  const rawOut = url.searchParams.get("checkOut") ?? "";
  const checkIn = isValidDate(rawIn) && rawIn >= todayDate ? rawIn : "";
  const checkOut = checkIn && isValidDate(rawOut) && rawOut > checkIn ? rawOut : "";
  const guestLimit = Math.min(MAX_GUESTS, apartment.maxGuests);
  const guests = clampGuests(url.searchParams.get("guests"), guestLimit);

  const [occupied, cancellationDays] = await Promise.all([
    getOccupiedNights(env.DB, apartment.id, todayDate, addDays(todayDate, CALENDAR_MONTHS * 31 + 31)),
    freeCancellationDays(),
  ]);

  let price = null;
  if (checkIn && checkOut) {
    price = await quoteStay(apartment, { checkIn, checkOut, guests });
    if (price.ok && occupied.some((night) => night >= checkIn && night < checkOut)) {
      price = { ok: false as const, error: "unavailable" as const };
    }
  }

  return {
    locale,
    today: todayDate,
    apartment: {
      slug: apartment.slug,
      name: apartment.name,
      description: apartment.description,
      amenities: apartment.amenities,
      maxGuests: apartment.maxGuests,
      minNights: apartment.minNights,
      basePriceCents: apartment.basePriceCents,
      photos: apartment.photoKeys.map(photoUrl),
    },
    occupied,
    checkIn,
    checkOut,
    guests,
    guestLimit,
    price,
    cancellationDays,
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const locale = localeFromPath(new URL(request.url).pathname);
  const form = await request.formData();
  const text = (name: string) => String(form.get(name) ?? "").trim();

  const guestEmail = text("email").slice(0, 200);
  const fail = (error: string, vars: Record<string, number> = {}) =>
    data({ error, vars }, { status: 400 });

  const parsed = parseGuestDetails(text, today());
  if (!parsed.ok) return fail(parsed.error);
  const details = parsed.details;
  const guestName = fullName(details).slice(0, 200);
  if (!EMAIL_RE.test(guestEmail)) return fail("email");
  if (form.get("terms") !== "on") return fail("terms");
  // Never more than two guests, whatever the form sends
  if (Number(text("guests")) > MAX_GUESTS) return fail("too_many_guests", { maxGuests: MAX_GUESTS });

  const result = await startCheckout({
    slug: params.slug,
    checkIn: text("checkIn"),
    checkOut: text("checkOut"),
    guests: Number(text("guests")),
    guestName,
    guestEmail,
    guestPhone: text("phone").slice(0, 50),
    locale,
    details,
  });
  if (result.ok) return redirect(result.url);

  if (result.error === "not_found") throw data("Not found", { status: 404 });
  const { ok: _ok, error, ...vars } = result;
  return fail(error, vars as Record<string, number>);
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  if (!loaderData) return [{ title: translator(localeFromPath(location.pathname))("notFound.title") }];
  const t = translator(loaderData.locale);
  return [
    { title: `${loaderData.apartment.name} · ${t("site.name")}` },
    { name: "description", content: loaderData.apartment.description.slice(0, 160) },
    ...alternateLinks(location.pathname),
  ];
}

// Grid placement for photo i of n (1–5): a large first photo, the rest beside it.
function galleryCell(i: number, n: number) {
  if (n === 1) return "aspect-[16/9] sm:col-span-4";
  if (n === 2) return "aspect-[4/3] sm:col-span-2";
  if (i === 0) return "aspect-[4/3] sm:col-span-2 sm:row-span-2 sm:aspect-auto";
  if (n === 3 || (n === 4 && i === 1)) return "aspect-[4/3] sm:col-span-2 sm:aspect-[8/3]";
  return "aspect-[4/3]";
}

export default function Apartment({ loaderData, actionData }: Route.ComponentProps) {
  const { locale, apartment, occupied, checkIn, checkOut, guests, guestLimit, price, cancellationDays } =
    loaderData;
  const t = translator(locale);
  const navigation = useNavigation();
  const submitting = navigation.state === "submitting";
  const path = localePath(locale, `/apartments/${apartment.slug}`);

  const hrefFor = (inDate: string, outDate: string) =>
    `${path}?checkIn=${inDate}${outDate ? `&checkOut=${outDate}` : ""}&guests=${guests}`;

  const errorText = (error: string, vars: Record<string, string | number> = {}) =>
    t(`error.${error}` as MessageKey, vars);

  return (
    <div className="space-y-8 pb-20 lg:pb-0">
      {/* Phones: price and a shortcut to the booking card, always in reach */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-double border-ink/25 bg-paper/95 px-5 py-3 shadow-lift backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <p className="text-sm leading-tight">
            {price?.ok ? (
              <>
                <span className="block text-base font-semibold text-ink">{formatMoney(price.totalCents, locale)}</span>
                <span className="text-ink/60">{t("quote.nights", { nights: price.nights.length })}</span>
              </>
            ) : (
              <span className="font-semibold text-ink">
                {t("apartment.from", { price: formatMoney(apartment.basePriceCents, locale) })}
              </span>
            )}
          </p>
          <a href={price?.ok ? "#book" : "#availability"} className="btn shrink-0">
            {price?.ok ? t("nav.book") : t("apartment.checkDates")}
          </a>
        </div>
      </div>

      <div>
        <Link
          to={localePath(locale, "/")}
          className="inline-flex items-center gap-1.5 font-sans text-sm text-ink/60 transition hover:text-brand-700"
        >
          <Icon name="arrowLeft" className="h-4 w-4" />
          {t("apartment.back")}
        </Link>
        <p className="script mt-4 text-2xl text-rose">{t("home.welcome")}</p>
        <h1 className="heading text-5xl italic sm:text-6xl">{apartment.name}</h1>
        <Ornament className="mt-2 h-5 w-40 -ml-2 text-brand-600" />
        <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 font-sans text-sm text-ink/70">
          <span className="flex items-center gap-1.5"><Icon name="users" className="h-4.5 w-4.5 text-brand-600" />{t("apartment.upTo", { guests: apartment.maxGuests })}</span>
          <span className="flex items-center gap-1.5"><Icon name="pin" className="h-4.5 w-4.5 text-teal" />{t("site.location")}</span>
        </p>
      </div>

      {apartment.photos.length > 0 && (
        <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0">
          {apartment.photos.slice(0, 5).map((src, i, shown) => (
            <a
              key={src}
              href={src}
              target="_blank"
              rel="noreferrer"
              className={`group w-[85%] shrink-0 snap-center overflow-hidden rounded-md border-[6px] border-paper bg-sand shadow-soft ring-1 ring-ink/10 sm:w-auto ${galleryCell(i, shown.length)}`}
            >
              <img
                src={src}
                alt={`${apartment.name} ${i + 1}`}
                loading={i === 0 ? "eager" : "lazy"}
                className="h-full w-full object-cover sepia-[.12] transition duration-500 group-hover:scale-[1.03] group-hover:sepia-0"
              />
            </a>
          ))}
        </div>
      )}

      <div className="grid gap-10 pt-2 lg:grid-cols-[1fr_24rem] lg:gap-14">
        <div className="space-y-12">
          {apartment.description && (
            <section className="whitespace-pre-line text-lg leading-relaxed text-ink/80 first-letter:float-left first-letter:mr-2 first-letter:font-display first-letter:text-6xl first-letter:leading-[0.85] first-letter:text-brand-600">
              {apartment.description}
            </section>
          )}

          {apartment.amenities.length > 0 && (
            <section>
              <h2 className="heading mb-5 text-3xl">{t("apartment.amenities")}</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {apartment.amenities.map((item, i) => (
                  <li key={item} className="flex items-center gap-3 rounded-xl border border-ink/10 bg-paper px-4 py-3 text-ink/80 shadow-soft">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-ink/80 ${AMENITY_COLOURS[i % AMENITY_COLOURS.length]}`}>
                      <Icon name={amenityIcon(item)} className="h-5 w-5" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Free dates fold away behind a bar and drop down when clicked */}
          <DropPanel
            id="availability"
            title={t("apartment.availability")}
            summary={
              checkIn && checkOut
                ? `${formatDate(checkIn, locale)} – ${formatDate(checkOut, locale)}`
                : checkIn
                  ? t("apartment.pickCheckOut")
                  : t("apartment.pickCheckIn")
            }
            defaultOpen={Boolean(checkIn && !checkOut)}
          >
            {apartment.minNights > 1 && (
              <p className="mb-4 font-sans text-sm text-ink/65">{t("apartment.minNights", { nights: apartment.minNights })}.</p>
            )}
            <AvailabilityCalendar
              locale={locale}
              today={loaderData.today}
              months={CALENDAR_MONTHS}
              labels={{ prev: t("calendar.prev"), next: t("calendar.next") }}
              occupied={occupied}
              checkIn={checkIn}
              checkOut={checkOut}
              hrefFor={hrefFor}
            />
            <div className="mt-5 flex flex-wrap gap-5 font-sans text-xs text-ink/65">
              <span className="flex items-center gap-2"><i className="h-3.5 w-3.5 rounded-full bg-paper ring-1 ring-ink/30" />{t("apartment.legendFree")}</span>
              <span className="flex items-center gap-2"><i className="h-3.5 w-3.5 rounded-full bg-sand" />{t("apartment.legendTaken")}</span>
              <span className="flex items-center gap-2"><i className="h-3.5 w-3.5 rounded-full bg-brand-600" />{t("apartment.legendSelected")}</span>
            </div>
          </DropPanel>
        </div>

        <aside id="book" className="scroll-mt-24 space-y-4 lg:sticky lg:top-24 lg:self-start">
          {/* An old hotel register card. Nothing clips it: the calendar drops down below the fields */}
          <RegisterCard
            title={t("quote.title")}
            subtitle={t("apartment.from", { price: formatMoney(apartment.basePriceCents, locale) })}
            stamp={t("register.subtitle")}
            className="space-y-5"
          >
            <Form method="get" preventScrollReset className="relative grid grid-cols-2 gap-x-4 gap-y-5 pb-4">
              <DateRangeFields
                locale={locale}
                today={loaderData.today}
                checkIn={checkIn}
                checkOut={checkOut}
                labels={{ checkIn: t("search.checkIn"), checkOut: t("search.checkOut") }}
              />
              <GuestsField
                label={t("search.guests")}
                defaultValue={guests}
                max={guestLimit}
                messages={{
                  limitTitle: t("guests.limitTitle"),
                  limitText: t("guests.limitText", { max: guestLimit }),
                  maxNote: t("guests.maxNote", { max: guestLimit }),
                  fewer: t("guests.fewer"),
                  more: t("guests.more"),
                  close: t("guests.close"),
                }}
              />
              <button className="btn-secondary self-end" type="submit">{t("quote.update")}</button>
            </Form>

            {price && !price.ok && (
              <p className="alert-error" role="alert">
                {errorText(price.error, price as unknown as Record<string, number>)}
              </p>
            )}

            {price?.ok && (
              <>
                <dl className="space-y-2 rounded-2xl bg-cream p-4 text-sm">
                  <div className="flex justify-between text-stone-500">
                    <dt>{formatDate(checkIn, locale)} – {formatDate(checkOut, locale)}</dt>
                  </div>
                  <div className="flex justify-between">
                    <dt>{t("quote.nights", { nights: price.nights.length })}</dt>
                    <dd>{formatMoney(price.subtotalCents, locale)}</dd>
                  </div>
                  {price.discountCents > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <dt>{t("quote.discount", { percent: price.discountPercent })}</dt>
                      <dd>−{formatMoney(price.discountCents, locale)}</dd>
                    </div>
                  )}
                  {price.cleaningFeeCents > 0 && (
                    <div className="flex justify-between">
                      <dt>{t("quote.cleaning")}</dt>
                      <dd>{formatMoney(price.cleaningFeeCents, locale)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-stone-200 pt-3 text-base font-semibold">
                    <dt>{t("quote.total")}</dt>
                    <dd>{formatMoney(price.totalCents, locale)}</dd>
                  </div>
                </dl>

                <Form method="post" className="space-y-3 border-t border-stone-200/70 pt-5">
                  <h3 className="heading text-lg">{t("form.title")}</h3>
                  <input type="hidden" name="checkIn" value={checkIn} />
                  <input type="hidden" name="checkOut" value={checkOut} />
                  <input type="hidden" name="guests" value={guests} />
                  <div>
                    <label className="label" htmlFor="email">{t("form.email")}</label>
                    <input className="input" type="email" id="email" name="email" autoComplete="email" maxLength={200} required />
                  </div>
                  <div>
                    <label className="label" htmlFor="phone">{t("form.phone")}</label>
                    <input className="input" type="tel" id="phone" name="phone" autoComplete="tel" maxLength={50} />
                  </div>
                  <GuestDetailsFields locale={locale} today={loaderData.today} />
                  <label className="flex items-start gap-2.5 text-sm text-stone-700">
                    <input type="checkbox" name="terms" required className="mt-0.5 h-4 w-4 accent-brand-600" />
                    <span>
                      {t("form.terms")} (
                      <Link to={localePath(locale, "/terms")} target="_blank" className="underline">
                        {t("nav.terms")}
                      </Link>
                      )
                    </span>
                  </label>

                  {actionData?.error && (
                    <p className="alert-error" role="alert">
                      {errorText(actionData.error, actionData.vars)}
                    </p>
                  )}

                  <button className="btn w-full py-3 text-base" type="submit" disabled={submitting}>
                    {t("form.submit", { price: formatMoney(price.totalCents, locale) })}
                  </button>
                  <p className="text-xs text-stone-500">{t("form.secure")}</p>
                  <p className="text-xs text-stone-500">{t("terms.cancellation", { days: cancellationDays })}</p>
                </Form>
              </>
            )}
          </RegisterCard>
        </aside>
      </div>
    </div>
  );
}
