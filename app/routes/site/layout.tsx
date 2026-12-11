import { Link, Outlet, useLocation } from "react-router";
import { Icon } from "~/components/Icon";
import { Ornament } from "~/components/Ornament";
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
        <div className="border-b border-mustard/25 bg-night/95 text-paper backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3">
            <Link to={localePath(locale, "/")} className="group flex items-center gap-3 leading-tight">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-mustard bg-mustard text-night shadow-[0_0_18px_rgb(242_180_90/0.45)] transition group-hover:-rotate-6">
                <Icon name="key" className="h-5 w-5" />
              </span>
              <span>
                <span className="heading block text-[22px] italic text-paper group-hover:text-ember">{t("site.name")}</span>
                <span className="block font-sans text-[10px] font-bold uppercase tracking-[0.24em] text-mustard">
                  {t("site.location")}
                </span>
              </span>
            </Link>
            <nav className="flex items-center gap-1 font-sans text-sm sm:gap-2">
              <Link
                to={localePath(locale, "/")}
                className="hidden rounded-full px-3 py-1.5 text-paper/80 transition hover:bg-white/10 hover:text-paper sm:inline-block"
              >
                {t("nav.apartments")}
              </Link>
              <Link
                to={localePath(locale, "/terms")}
                className="hidden rounded-full px-3 py-1.5 text-paper/80 transition hover:bg-white/10 hover:text-paper md:inline-block"
              >
                {t("nav.terms")}
              </Link>
              <Link to={localePath(locale, "/") + "#apartments"} className="btn hidden px-4 py-1.5 lg:inline-flex">
                {t("nav.book")}
              </Link>
              <span className="ml-1 flex rounded-full border border-paper/20 bg-white/5 p-1" aria-label={t("nav.language")}>
                {LOCALES.map((code) => (
                  <Link
                    key={code}
                    to={localePath(code, barePath) + search}
                    hrefLang={code}
                    title={LOCALE_NAMES[code]}
                    aria-current={code === locale ? "true" : undefined}
                    className={
                      code === locale
                        ? "rounded-full bg-mustard px-2.5 py-1 text-xs font-bold uppercase text-night"
                        : "rounded-full px-2.5 py-1 text-xs font-bold uppercase text-paper/55 transition hover:text-paper"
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

      <footer className="relative mt-16 bg-night text-cream">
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
