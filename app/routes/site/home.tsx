import { env } from "cloudflare:workers";
import { Form, Link } from "react-router";
import { CozyScene } from "~/components/CozyScene";
import { DateRangeFields } from "~/components/DateField";
import { Ornament, Vignette } from "~/components/Vignette";
import { amenityIcon, Icon } from "~/components/Icon";
import { listApartments, photoUrl } from "~/lib/apartments.server";
import { getOccupiedNights } from "~/lib/availability";
import { quoteStay } from "~/lib/bookings.server";
import { freeCancellationDays } from "~/lib/config.server";
import { isValidDate, today } from "~/lib/dates";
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


// A pop of colour per apartment card, in turn
const CARD_THEMES = [
  { tape: "bg-rose/70", stamp: "bg-rose text-paper", tilt: "-rotate-[1.5deg]" },
  { tape: "bg-sage/70", stamp: "bg-sage text-paper", tilt: "rotate-[1.5deg]" },
  { tape: "bg-mustard/70", stamp: "bg-mustard text-ink", tilt: "-rotate-1" },
  { tape: "bg-teal/70", stamp: "bg-teal text-paper", tilt: "rotate-1" },
];

function SectionTitle({ eyebrow, title, center = true }: { eyebrow?: string; title: string; center?: boolean }) {
  return (
    <div className={`flex flex-col items-center text-center ${center ? "" : "lg:items-start lg:text-left"}`}>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2 className="heading mt-2 text-3xl sm:text-[2.6rem] sm:leading-tight">{title}</h2>
      <Ornament className={`mt-3 h-5 w-40 text-brand-600 ${center ? "" : "lg:-ml-2"}`} />
    </div>
  );
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { locale, searching, search, apartments, minDate, heroPhotos, cancellationDays } = loaderData;
  const t = translator(locale);
  const query = searching
    ? `?checkIn=${search.checkIn}&checkOut=${search.checkOut}&guests=${search.guests}`
    : "";

  const perks = [
    { icon: "tag", text: t("home.perkDirect"), color: "text-brand-600" },
    { icon: "pin", text: t("home.perkLocation"), color: "text-teal" },
    { icon: "shield", text: t("home.perkSecure"), color: "text-sage" },
  ] as const;

  const direct = [
    { vignette: "cup", bar: "bg-mustard", title: t("home.directPriceTitle"), text: t("home.directPriceText") },
    { vignette: "lantern", bar: "bg-teal", title: t("home.directSecureTitle"), text: t("home.directSecureText") },
    { vignette: "candle", bar: "bg-rose", title: t("home.directCancelTitle"), text: t("home.directCancelText", { days: cancellationDays }) },
  ] as const;

  const areaPhoto = heroPhotos[1] ?? heroPhotos[0];

  return (
    <div className="space-y-20 sm:space-y-28">
      {/* Animated old-town scene with a paper "ticket" holding the welcome and the search */}
      <section className="-mt-8 sm:-mt-10">
        <div className="relative mx-[calc(50%-50vw)] h-[24rem] overflow-hidden border-b-4 border-double border-ink/30 sm:h-[36rem]">
          <CozyScene className="absolute inset-0 h-full w-full" />
        </div>

        <div className="a-rise card relative z-10 mx-auto -mt-6 max-w-4xl px-5 pb-6 pt-8 text-center sm:-mt-10 sm:px-10 sm:pt-10">
          <p className="script text-3xl text-rose sm:text-4xl">{t("home.welcome")}</p>
          <p className="eyebrow mt-2 text-teal">{t("site.location")}</p>
          <h1 className="heading mx-auto mt-3 max-w-2xl text-[2.1rem] leading-[1.1] sm:text-5xl">{t("home.heroTitle")}</h1>
          <p className="mx-auto mt-4 max-w-xl text-lg leading-relaxed text-ink/75">{t("home.heroText")}</p>

          <Form
            method="get"
            className="mt-7 grid grid-cols-2 items-end gap-3 rounded-2xl border-2 border-dashed border-ink/20 bg-cream/60 p-3 text-left sm:grid-cols-[1fr_1fr_6rem_auto] sm:p-4"
          >
            <DateRangeFields
              locale={locale}
              today={minDate}
              checkIn={search.checkIn}
              checkOut={search.checkOut}
              labels={{ checkIn: t("search.checkIn"), checkOut: t("search.checkOut") }}
            />
            <div>
              <label className="label px-1" htmlFor="guests">{t("search.guests")}</label>
              <input className="input" type="number" id="guests" name="guests" min={1} max={20} defaultValue={search.guests} />
            </div>
            <button className="btn h-[44px]" type="submit">{t("search.submit")}</button>
          </Form>

          <ul className="mt-5 flex flex-wrap justify-center gap-x-6 gap-y-2 font-sans text-sm text-ink/70">
            {perks.map((perk) => (
              <li key={perk.icon} className="flex items-center gap-2">
                <Icon name={perk.icon} className={`h-4.5 w-4.5 ${perk.color}`} />
                {perk.text}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* The apartments, as taped-in polaroids */}
      <section id="apartments" className="scroll-mt-28">
        <SectionTitle eyebrow={t("site.location")} title={searching ? t("search.results") : t("home.all")} />
        {searching && (
          <div className="mt-5 flex justify-center">
            <Link to={localePath(locale, "/")} className="btn-secondary">
              {t("search.clear")}
            </Link>
          </div>
        )}

        {apartments.length === 0 ? (
          <p className="card mx-auto mt-10 max-w-xl text-center text-ink/70">{searching ? t("search.none") : t("home.empty")}</p>
        ) : (
          <ul className="mt-12 grid gap-x-10 gap-y-14 sm:grid-cols-2">
            {apartments.map((apartment, i) => {
              const theme = CARD_THEMES[i % CARD_THEMES.length];
              return (
                <li key={apartment.slug}>
                  <Link
                    to={localePath(locale, `/apartments/${apartment.slug}`) + query}
                    className={`group relative block transition duration-300 hover:rotate-0 hover:-translate-y-1 focus-visible:outline-none ${theme.tilt}`}
                  >
                    <span className={`tape ${theme.tape}`} />
                    <div className="polaroid">
                      <div className="relative aspect-[4/3] overflow-hidden bg-sand">
                        {apartment.photo && (
                          <img
                            src={apartment.photo}
                            alt={apartment.name}
                            loading="lazy"
                            className="h-full w-full object-cover sepia-[.12] transition duration-500 group-hover:scale-[1.03] group-hover:sepia-0"
                          />
                        )}
                        {/* Price as a round stamp */}
                        <span
                          className={`absolute bottom-3 right-3 flex h-[5.5rem] w-[5.5rem] -rotate-12 flex-col items-center justify-center rounded-full border-2 border-dashed border-paper/80 text-center font-sans leading-tight shadow-lift ring-4 ring-paper/40 ${theme.stamp}`}
                        >
                          <span className="text-[10px] font-bold uppercase tracking-wider opacity-90">
                            {apartment.totalCents !== null ? t("quote.total") : t("apartment.fromShort")}
                          </span>
                          <span className="text-lg font-bold">
                            {formatMoney(apartment.totalCents ?? apartment.basePriceCents, locale)}
                          </span>
                          <span className="text-[10px] opacity-90">
                            {apartment.totalCents !== null
                              ? t("quote.nights", { nights: apartment.nights })
                              : t("apartment.perNight")}
                          </span>
                        </span>
                      </div>
                      <div className="px-2 pb-1 pt-4">
                        <div className="flex items-baseline justify-between gap-3">
                          <h3 className="heading text-3xl italic group-hover:text-brand-700">{apartment.name}</h3>
                          <span className="flex shrink-0 items-center gap-1.5 font-sans text-sm text-ink/60">
                            <Icon name="users" className="h-4 w-4" />
                            {t("apartment.upTo", { guests: apartment.maxGuests })}
                          </span>
                        </div>
                        {apartment.description && (
                          <p className="mt-2 line-clamp-2 text-[15px] leading-relaxed text-ink/70">{apartment.description}</p>
                        )}
                        {apartment.amenities.length > 0 && (
                          <ul className="mt-3 flex flex-wrap gap-2.5 text-ink/55">
                            {apartment.amenities.map((item) => (
                              <li key={item} title={item}>
                                <Icon name={amenityIcon(item)} className="h-5 w-5" />
                                <span className="sr-only">{item}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Why book direct, with little animated vignettes */}
      <section className="relative mx-[calc(50%-50vw)] bg-teal-soft/60 px-5 py-16 sm:py-20">
        <div className="awning absolute inset-x-0 top-0 h-1.5 opacity-80" />
        <div className="mx-auto max-w-6xl">
          <SectionTitle eyebrow={t("home.directEyebrow")} title={t("home.directTitle")} />
          <ul className="mt-12 grid gap-8 md:grid-cols-3">
            {direct.map((item) => (
              <li key={item.vignette} className="card relative overflow-hidden pt-8 text-center">
                <span className={`absolute inset-x-0 top-0 h-1.5 ${item.bar}`} />
                <Vignette name={item.vignette} className="mx-auto h-24 w-24" />
                <h3 className="heading mt-3 text-2xl">{item.title}</h3>
                <p className="mt-2 leading-relaxed text-ink/70">{item.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* The neighbourhood */}
      <section className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        {areaPhoto && (
          <div className="relative mx-auto w-full max-w-lg rotate-2 lg:rotate-[-2deg]">
            <span className="tape bg-mustard/70" />
            <div className="polaroid">
              <img src={areaPhoto.src} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover sepia-[.12]" />
              <p className="script pt-3 text-center text-2xl text-ink/80">{t("home.areaCaption")}</p>
            </div>
          </div>
        )}
        <div className="text-center lg:text-left">
          <SectionTitle eyebrow={t("home.areaEyebrow")} title={t("home.areaTitle")} center={false} />
          <p className="mt-5 text-lg leading-relaxed text-ink/75">{t("home.areaText")}</p>
          <div className="mt-8 flex items-center justify-center gap-5 lg:justify-start">
            <a href="#apartments" className="btn">
              {t("nav.book")}
              <Icon name="arrowRight" className="h-4 w-4" />
            </a>
            <Vignette name="record" className="h-20 w-20" />
          </div>
        </div>
      </section>
    </div>
  );
}
