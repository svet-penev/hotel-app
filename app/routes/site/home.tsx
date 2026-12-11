import { env } from "cloudflare:workers";
import { Form, Link } from "react-router";
import { listApartments, photoUrl } from "~/lib/apartments.server";
import { getOccupiedNights } from "~/lib/availability";
import { quoteStay } from "~/lib/bookings.server";
import { addDays, isValidDate, today } from "~/lib/dates";
import { formatMoney, localeFromPath, localePath, translator } from "~/lib/i18n";
import { alternateLinks } from "~/lib/seo";
import type { Route } from "./+types/home";

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const locale = localeFromPath(url.pathname);
  const checkIn = url.searchParams.get("checkIn") ?? "";
  const checkOut = url.searchParams.get("checkOut") ?? "";
  const guests = Math.max(1, Number(url.searchParams.get("guests")) || 2);
  const searching = isValidDate(checkIn) && isValidDate(checkOut);

  const apartments = await listApartments(locale);
  const cards = await Promise.all(
    apartments.map(async (apartment) => {
      const card = {
        slug: apartment.slug,
        name: apartment.name,
        description: apartment.description,
        maxGuests: apartment.maxGuests,
        basePriceCents: apartment.basePriceCents,
        photo: apartment.photoKeys[0] ? photoUrl(apartment.photoKeys[0]) : null,
        totalCents: null as number | null,
        nights: 0,
      };
      if (!searching) return card;

      const price = await quoteStay(apartment, { checkIn, checkOut, guests });
      if (!price.ok) return null;
      const taken = await getOccupiedNights(env.DB, apartment.id, checkIn, checkOut);
      if (taken.length > 0) return null;
      return { ...card, totalCents: price.totalCents, nights: price.nights.length };
    }),
  );

  return {
    locale,
    searching,
    search: { checkIn, checkOut, guests },
    minDate: today(),
    apartments: cards.filter((card) => card !== null),
  };
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const t = translator(loaderData?.locale ?? "en");
  return [
    { title: t("site.name") },
    { name: "description", content: t("site.tagline") },
    ...alternateLinks(location.pathname),
  ];
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { locale, searching, search, apartments, minDate } = loaderData;
  const t = translator(locale);
  const query = searching
    ? `?checkIn=${search.checkIn}&checkOut=${search.checkOut}&guests=${search.guests}`
    : "";

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-brand-700 px-6 py-10 text-white sm:px-10">
        <h1 className="text-3xl font-bold sm:text-4xl">{t("site.name")}</h1>
        <p className="mt-2 max-w-2xl text-brand-100">{t("site.tagline")}</p>

        <Form method="get" className="mt-6 grid gap-3 rounded-2xl bg-white p-4 text-stone-900 sm:grid-cols-[1fr_1fr_8rem_auto] sm:items-end">
          <div>
            <label className="label" htmlFor="checkIn">{t("search.checkIn")}</label>
            <input className="input" type="date" id="checkIn" name="checkIn" min={minDate} defaultValue={search.checkIn} required />
          </div>
          <div>
            <label className="label" htmlFor="checkOut">{t("search.checkOut")}</label>
            <input className="input" type="date" id="checkOut" name="checkOut" min={addDays(minDate, 1)} defaultValue={search.checkOut} required />
          </div>
          <div>
            <label className="label" htmlFor="guests">{t("search.guests")}</label>
            <input className="input" type="number" id="guests" name="guests" min={1} max={20} defaultValue={search.guests} />
          </div>
          <button className="btn" type="submit">{t("search.submit")}</button>
        </Form>
      </section>

      <section>
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-xl font-bold">{searching ? t("search.results") : t("home.all")}</h2>
          {searching && (
            <Link to={localePath(locale, "/")} className="text-sm text-brand-700 underline">
              {t("search.clear")}
            </Link>
          )}
        </div>

        {apartments.length === 0 ? (
          <p className="card text-stone-600">{searching ? t("search.none") : t("home.empty")}</p>
        ) : (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {apartments.map((apartment) => (
              <li key={apartment.slug}>
                <Link
                  to={localePath(locale, `/apartments/${apartment.slug}`) + query}
                  className="group block overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs transition hover:shadow-md"
                >
                  <div className="aspect-[4/3] bg-stone-200">
                    {apartment.photo && (
                      <img src={apartment.photo} alt={apartment.name} loading="lazy" className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="space-y-1 p-4">
                    <h3 className="text-lg font-semibold group-hover:text-brand-700">{apartment.name}</h3>
                    <p className="text-sm text-stone-500">{t("apartment.upTo", { guests: apartment.maxGuests })}</p>
                    <p className="pt-1 font-semibold">
                      {apartment.totalCents !== null
                        ? t("apartment.totalFor", {
                            price: formatMoney(apartment.totalCents, locale),
                            nights: apartment.nights,
                          })
                        : t("apartment.from", { price: formatMoney(apartment.basePriceCents, locale) })}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
