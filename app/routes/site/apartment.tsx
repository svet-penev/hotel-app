import { env } from "cloudflare:workers";
import { data, Form, Link, redirect, useNavigation } from "react-router";
import { AvailabilityCalendar } from "~/components/AvailabilityCalendar";
import { getApartmentBySlug, photoUrl } from "~/lib/apartments.server";
import { getOccupiedNights } from "~/lib/availability";
import { quoteStay, startCheckout } from "~/lib/bookings.server";
import { freeCancellationDays } from "~/lib/config.server";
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
  const guests = Math.min(
    apartment.maxGuests,
    Math.max(1, Number(url.searchParams.get("guests")) || 2),
  );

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
    price,
    cancellationDays,
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const locale = localeFromPath(new URL(request.url).pathname);
  const form = await request.formData();
  const text = (name: string) => String(form.get(name) ?? "").trim();

  const guestName = text("name").slice(0, 200);
  const guestEmail = text("email").slice(0, 200);
  const fail = (error: string, vars: Record<string, number> = {}) =>
    data({ error, vars }, { status: 400 });

  if (!guestName) return fail("name");
  if (!EMAIL_RE.test(guestEmail)) return fail("email");
  if (form.get("terms") !== "on") return fail("terms");

  const result = await startCheckout({
    slug: params.slug,
    checkIn: text("checkIn"),
    checkOut: text("checkOut"),
    guests: Number(text("guests")),
    guestName,
    guestEmail,
    guestPhone: text("phone").slice(0, 50),
    locale,
  });
  if (result.ok) return redirect(result.url);

  if (result.error === "not_found") throw data("Not found", { status: 404 });
  const { ok: _ok, error, ...vars } = result;
  return fail(error, vars as Record<string, number>);
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  if (!loaderData) return [{ title: "Not found" }];
  const t = translator(loaderData.locale);
  return [
    { title: `${loaderData.apartment.name} · ${t("site.name")}` },
    { name: "description", content: loaderData.apartment.description.slice(0, 160) },
    ...alternateLinks(location.pathname),
  ];
}

export default function Apartment({ loaderData, actionData }: Route.ComponentProps) {
  const { locale, apartment, occupied, checkIn, checkOut, guests, price, cancellationDays } =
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
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">{apartment.name}</h1>
        <p className="mt-1 text-stone-500">
          {t("apartment.upTo", { guests: apartment.maxGuests })} ·{" "}
          {t("apartment.from", { price: formatMoney(apartment.basePriceCents, locale) })}
        </p>
      </div>

      {apartment.photos.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-4">
          {apartment.photos.slice(0, 5).map((src, i) => (
            <a
              key={src}
              href={src}
              target="_blank"
              rel="noreferrer"
              className={`overflow-hidden rounded-2xl bg-stone-200 ${i === 0 ? "aspect-[4/3] sm:col-span-2 sm:row-span-2" : "aspect-[4/3]"}`}
            >
              <img src={src} alt={`${apartment.name} ${i + 1}`} loading={i === 0 ? "eager" : "lazy"} className="h-full w-full object-cover" />
            </a>
          ))}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-8">
          {apartment.description && (
            <section className="whitespace-pre-line leading-relaxed text-stone-700">
              {apartment.description}
            </section>
          )}

          {apartment.amenities.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-bold">{t("apartment.amenities")}</h2>
              <ul className="grid gap-x-6 gap-y-1 text-stone-700 sm:grid-cols-2">
                {apartment.amenities.map((item) => (
                  <li key={item}>✓ {item}</li>
                ))}
              </ul>
            </section>
          )}

          <section id="availability">
            <h2 className="mb-1 text-xl font-bold">{t("apartment.availability")}</h2>
            <p className="mb-4 text-sm text-stone-600">
              {checkIn && !checkOut ? t("apartment.pickCheckOut") : t("apartment.pickCheckIn")}
              {apartment.minNights > 1 && ` ${t("apartment.minNights", { nights: apartment.minNights })}.`}
            </p>
            <AvailabilityCalendar
              locale={locale}
              today={loaderData.today}
              months={CALENDAR_MONTHS}
              occupied={occupied}
              checkIn={checkIn}
              checkOut={checkOut}
              hrefFor={hrefFor}
            />
            <div className="mt-4 flex flex-wrap gap-4 text-xs text-stone-600">
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-emerald-50 ring-1 ring-emerald-200" />{t("apartment.legendFree")}</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-stone-200" />{t("apartment.legendTaken")}</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-brand-600" />{t("apartment.legendSelected")}</span>
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div className="card space-y-4">
            <h2 className="text-lg font-bold">{t("quote.title")}</h2>

            <Form method="get" preventScrollReset className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="checkIn">{t("search.checkIn")}</label>
                <input className="input" type="date" id="checkIn" name="checkIn" min={loaderData.today} defaultValue={checkIn} key={`in-${checkIn}`} required />
              </div>
              <div>
                <label className="label" htmlFor="checkOut">{t("search.checkOut")}</label>
                <input className="input" type="date" id="checkOut" name="checkOut" min={addDays(checkIn || loaderData.today, 1)} defaultValue={checkOut} key={`out-${checkOut}`} required />
              </div>
              <div>
                <label className="label" htmlFor="guests">{t("search.guests")}</label>
                <select className="input" id="guests" name="guests" defaultValue={guests} key={`g-${guests}`}>
                  {Array.from({ length: apartment.maxGuests }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
              <button className="btn-secondary self-end" type="submit">{t("quote.update")}</button>
            </Form>

            {price && !price.ok && (
              <p className="alert-error" role="alert">
                {errorText(price.error, price as unknown as Record<string, number>)}
              </p>
            )}

            {price?.ok && (
              <>
                <dl className="space-y-1.5 border-t border-stone-200 pt-4 text-sm">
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
                  <div className="flex justify-between border-t border-stone-200 pt-2 text-base font-bold">
                    <dt>{t("quote.total")}</dt>
                    <dd>{formatMoney(price.totalCents, locale)}</dd>
                  </div>
                </dl>

                <Form method="post" className="space-y-3 border-t border-stone-200 pt-4">
                  <h3 className="font-semibold">{t("form.title")}</h3>
                  <input type="hidden" name="checkIn" value={checkIn} />
                  <input type="hidden" name="checkOut" value={checkOut} />
                  <input type="hidden" name="guests" value={guests} />
                  <div>
                    <label className="label" htmlFor="name">{t("form.name")}</label>
                    <input className="input" id="name" name="name" autoComplete="name" maxLength={200} required />
                  </div>
                  <div>
                    <label className="label" htmlFor="email">{t("form.email")}</label>
                    <input className="input" type="email" id="email" name="email" autoComplete="email" maxLength={200} required />
                  </div>
                  <div>
                    <label className="label" htmlFor="phone">{t("form.phone")}</label>
                    <input className="input" type="tel" id="phone" name="phone" autoComplete="tel" maxLength={50} />
                  </div>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="terms" required className="mt-1" />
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

                  <button className="btn w-full" type="submit" disabled={submitting}>
                    {t("form.submit", { price: formatMoney(price.totalCents, locale) })}
                  </button>
                  <p className="text-xs text-stone-500">{t("form.secure")}</p>
                  <p className="text-xs text-stone-500">{t("terms.cancellation", { days: cancellationDays })}</p>
                </Form>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
