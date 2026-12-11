import { Link, Outlet, useLocation } from "react-router";
import { Icon } from "~/components/Icon";
import { Ornament } from "~/components/Vignette";
import {
  LOCALE_NAMES,
  LOCALES,
  localeFromPath,
  localePath,
  stripLocale,
  translator,
} from "~/lib/i18n";

export default function SiteLayout() {
  const { pathname, search } = useLocation();
  const locale = localeFromPath(pathname);
  const t = translator(locale);
  const barePath = stripLocale(pathname);

  return (
    <div className="paper flex min-h-screen flex-col font-body">
      <header className="sticky top-0 z-20">
        {/* Striped shop awning with a scalloped edge */}
        <div className="awning h-2.5" />
        <div className="border-b-2 border-double border-ink/25 bg-cream/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3">
            <Link to={localePath(locale, "/")} className="group flex items-center gap-3 leading-tight">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-mustard text-ink shadow-[0_2px_0_var(--color-ink)] transition group-hover:-rotate-6">
                <Icon name="key" className="h-5 w-5" />
              </span>
              <span>
                <span className="heading block text-[22px] italic group-hover:text-brand-700">{t("site.name")}</span>
                <span className="block font-sans text-[10px] font-bold uppercase tracking-[0.24em] text-teal">
                  {t("site.location")}
                </span>
              </span>
            </Link>
            <nav className="flex items-center gap-1 font-sans text-sm sm:gap-2">
              <Link
                to={localePath(locale, "/")}
                className="hidden rounded-full px-3 py-1.5 text-ink/80 transition hover:bg-mustard-soft hover:text-ink sm:inline-block"
              >
                {t("nav.apartments")}
              </Link>
              <Link
                to={localePath(locale, "/terms")}
                className="hidden rounded-full px-3 py-1.5 text-ink/80 transition hover:bg-mustard-soft hover:text-ink md:inline-block"
              >
                {t("nav.terms")}
              </Link>
              <Link to={localePath(locale, "/") + "#apartments"} className="btn hidden px-4 py-1.5 lg:inline-flex">
                {t("nav.book")}
              </Link>
              <span className="ml-1 flex rounded-full border border-ink/20 bg-paper p-1" aria-label={t("nav.language")}>
                {LOCALES.map((code) => (
                  <Link
                    key={code}
                    to={localePath(code, barePath) + search}
                    hrefLang={code}
                    title={LOCALE_NAMES[code]}
                    aria-current={code === locale ? "true" : undefined}
                    className={
                      code === locale
                        ? "rounded-full bg-teal px-2.5 py-1 text-xs font-bold uppercase text-paper"
                        : "rounded-full px-2.5 py-1 text-xs font-bold uppercase text-ink/50 transition hover:text-ink"
                    }
                  >
                    {code}
                  </Link>
                ))}
              </span>
            </nav>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:py-10">
        <Outlet />
      </main>

      <footer className="relative mt-16 bg-ink text-cream">
        <div className="awning absolute inset-x-0 top-0 h-2" />
        <div className="mx-auto max-w-6xl px-5 pb-10 pt-14">
          <div className="flex flex-col items-center text-center">
            <Ornament className="h-6 w-48 text-mustard" />
            <p className="heading mt-4 text-3xl italic text-cream">{t("site.name")}</p>
            <p className="mt-1 font-sans text-[11px] font-bold uppercase tracking-[0.24em] text-mustard">{t("site.location")}</p>
            <p className="mt-4 max-w-md text-cream/75">{t("site.tagline")}</p>
          </div>
          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-cream/15 pt-6 font-sans text-sm text-cream/60 sm:flex-row">
            <span>© {new Date().getFullYear()} {t("site.name")}</span>
            <Link to={localePath(locale, "/terms")} className="text-cream/80 underline-offset-4 hover:text-mustard hover:underline">
              {t("nav.terms")}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
