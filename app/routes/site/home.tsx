import { env } from "cloudflare:workers";
import { Form, Link } from "react-router";
import { amenityIcon, Icon } from "~/components/Icon";
import { listApartments, photoUrl } from "~/lib/apartments.server";
import { getOccupiedNights } from "~/lib/availability";
import { quoteStay } from "~/lib/bookings.server";
import { freeCancellationDays } from "~/lib/config.server";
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
        amenities: apartment.amenities.slice(0, 5),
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
    cancellationDays: await freeCancellationDays(),
    // Each apartment's last photo for the hero (the cards below show the first),
    // whatever the search finds
    heroPhotos: apartments
      .map((apartment) => {
        const key = apartment.photoKeys.at(-1);
        return key ? { src: photoUrl(key), alt: apartment.name } : null;
      })
      .filter((photo) => photo !== null)
      .slice(0, 2),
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
  const { locale, searching, search, apartments, minDate, heroPhotos, cancellationDays } = loaderData;
  const t = translator(locale);
  const query = searching
    ? `?checkIn=${search.checkIn}&checkOut=${search.checkOut}&guests=${search.guests}`
    : "";

  const perks = [
    { icon: "tag", text: t("home.perkDirect") },
    { icon: "pin", text: t("home.perkLocation") },
    { icon: "shield", text: t("home.perkSecure") },
  ] as const;

  const direct = [
    { icon: "tag", title: t("home.directPriceTitle"), text: t("home.directPriceText") },
    { icon: "shield", title: t("home.directSecureTitle"), text: t("home.directSecureText") },
    { icon: "calendar", title: t("home.directCancelTitle"), text: t("home.directCancelText", { days: cancellationDays }) },
  ] as const;

  return (
    <div className="space-y-16 sm:space-y-24">
      {/* Full-width hero picture; the search card overlaps its bottom edge */}
      <section className="-mt-8 sm:-mt-10">
        <div className="relative mx-[calc(50%-50vw)] h-[30rem] overflow-hidden bg-brand-900 sm:h-[36rem]">
          {heroPhotos[0] && (
            <img src={heroPhotos[0].src} alt="" className="absolute inset-0 h-full w-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/5" />
          <div className="relative mx-auto flex h-full max-w-6xl flex-col justify-end px-5 pb-32 text-white">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/85">{t("site.location")}</p>
            <h1 className="heading mt-3 max-w-3xl text-4xl leading-[1.08] text-white sm:text-6xl">{t("home.heroTitle")}</h1>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-white/90">{t("home.heroText")}</p>
          </div>
        </div>

        <div className="relative z-10 mx-auto -mt-20 max-w-4xl">
          <Form
            method="get"
            className="grid grid-cols-2 items-end gap-3 rounded-3xl border border-stone-200/70 bg-white p-4 shadow-lift sm:grid-cols-[1fr_1fr_6rem_auto] sm:p-5"
          >
            <div>
              <label className="label px-1" htmlFor="checkIn">{t("search.checkIn")}</label>
              <input className="input" type="date" id="checkIn" name="checkIn" min={minDate} defaultValue={search.checkIn} required />
            </div>
            <div>
              <label className="label px-1" htmlFor="checkOut">{t("search.checkOut")}</label>
              <input className="input" type="date" id="checkOut" name="checkOut" min={addDays(minDate, 1)} defaultValue={search.checkOut} required />
            </div>
            <div>
              <label className="label px-1" htmlFor="guests">{t("search.guests")}</label>
              <input className="input" type="number" id="guests" name="guests" min={1} max={20} defaultValue={search.guests} />
            </div>
            <button className="btn h-[42px]" type="submit">{t("search.submit")}</button>
          </Form>

          <ul className="mt-5 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-stone-600">
            {perks.map((perk) => (
              <li key={perk.icon} className="flex items-center gap-2">
                <Icon name={perk.icon} className="h-4.5 w-4.5 text-brand-600" />
                {perk.text}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="apartments" className="scroll-mt-24">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h2 className="heading text-3xl">{searching ? t("search.results") : t("home.all")}</h2>
          {searching && (
            <Link to={localePath(locale, "/")} className="btn-secondary">
              {t("search.clear")}
            </Link>
          )}
        </div>

        {apartments.length === 0 ? (
          <p className="card text-stone-600">{searching ? t("search.none") : t("home.empty")}</p>
        ) : (
          <ul className="grid gap-8 sm:grid-cols-2">
            {apartments.map((apartment) => (
              <li key={apartment.slug}>
                <Link
                  to={localePath(locale, `/apartments/${apartment.slug}`) + query}
                  className="group block focus-visible:outline-none"
                >
                  <div className="aspect-[4/3] overflow-hidden rounded-3xl bg-sand shadow-soft transition duration-300 group-hover:shadow-lift group-focus-visible:ring-4 group-focus-visible:ring-brand-200">
                    {apartment.photo && (
                      <img
                        src={apartment.photo}
                        alt={apartment.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                      />
                    )}
                  </div>
                  <div className="mt-4 flex items-start justify-between gap-4 px-1">
                    <div className="min-w-0">
                      <h3 className="heading text-2xl group-hover:text-brand-700">{apartment.name}</h3>
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-stone-500">
                        <Icon name="users" className="h-4 w-4" />
                        {t("apartment.upTo", { guests: apartment.maxGuests })}
                      </p>
                    </div>
                    <p className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-ink shadow-soft">
                      {apartment.totalCents !== null
                        ? t("apartment.totalFor", {
                            price: formatMoney(apartment.totalCents, locale),
                            nights: apartment.nights,
                          })
                        : t("apartment.from", { price: formatMoney(apartment.basePriceCents, locale) })}
                    </p>
                  </div>
                  {apartment.description && (
                    <p className="mt-2 line-clamp-2 px-1 text-[15px] leading-relaxed text-stone-600">{apartment.description}</p>
                  )}
                  {apartment.amenities.length > 0 && (
                    <ul className="mt-3 flex flex-wrap gap-3 px-1 text-stone-500">
                      {apartment.amenities.map((item) => (
                        <li key={item} title={item}>
                          <Icon name={amenityIcon(item)} className="h-5 w-5" />
                          <span className="sr-only">{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Why book direct */}
      <section className="rounded-[2rem] bg-sand/70 px-6 py-12 sm:px-12 sm:py-16">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow">{t("home.directEyebrow")}</p>
          <h2 className="heading mt-3 text-3xl sm:text-4xl">{t("home.directTitle")}</h2>
        </div>
        <ul className="mt-10 grid gap-5 sm:grid-cols-3">
          {direct.map((item) => (
            <li key={item.icon} className="rounded-3xl bg-white p-6 shadow-soft">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                <Icon name={item.icon} className="h-5.5 w-5.5" />
              </span>
              <h3 className="heading mt-4 text-xl">{item.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-stone-600">{item.text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* The neighbourhood */}
      <section className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
        {(heroPhotos[1] ?? heroPhotos[0]) && (
          <div className="aspect-[4/3] overflow-hidden rounded-[2rem] bg-sand shadow-lift">
            <img src={(heroPhotos[1] ?? heroPhotos[0]).src} alt="" loading="lazy" className="h-full w-full object-cover" />
          </div>
        )}
        <div>
          <p className="eyebrow">{t("home.areaEyebrow")}</p>
          <h2 className="heading mt-3 text-3xl sm:text-4xl">{t("home.areaTitle")}</h2>
          <p className="mt-4 text-lg leading-relaxed text-stone-600">{t("home.areaText")}</p>
          <a href="#apartments" className="btn mt-8">
            {t("nav.book")}
            <Icon name="arrowRight" className="h-4 w-4" />
          </a>
        </div>
      </section>
    </div>
  );
}
