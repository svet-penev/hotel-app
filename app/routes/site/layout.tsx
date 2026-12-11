import { Link, Outlet, useLocation } from "react-router";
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
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-stone-200/60 bg-cream/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3.5">
          <Link to={localePath(locale, "/")} className="group leading-tight">
            <span className="heading block text-xl group-hover:text-brand-700">{t("site.name")}</span>
            <span className="block text-[11px] font-medium uppercase tracking-[0.16em] text-stone-500">
              {t("site.location")}
            </span>
          </Link>
          <nav className="flex items-center gap-1 text-sm sm:gap-2">
            <Link
              to={localePath(locale, "/")}
              className="rounded-full px-3 py-1.5 text-stone-700 transition hover:bg-sand hover:text-ink"
            >
              {t("nav.apartments")}
            </Link>
            <Link
              to={localePath(locale, "/terms")}
              className="hidden rounded-full px-3 py-1.5 text-stone-700 transition hover:bg-sand hover:text-ink sm:inline-block"
            >
              {t("nav.terms")}
            </Link>
            <Link to={localePath(locale, "/") + "#apartments"} className="btn hidden px-4 py-2 md:inline-flex">
              {t("nav.book")}
            </Link>
            <span className="ml-1 flex rounded-full bg-sand p-1" aria-label="Language">
              {LOCALES.map((code) => (
                <Link
                  key={code}
                  to={localePath(code, barePath) + search}
                  hrefLang={code}
                  title={LOCALE_NAMES[code]}
                  aria-current={code === locale ? "true" : undefined}
                  className={
                    code === locale
                      ? "rounded-full bg-white px-2.5 py-1 text-xs font-semibold uppercase text-ink shadow-soft"
                      : "rounded-full px-2.5 py-1 text-xs font-semibold uppercase text-stone-500 transition hover:text-ink"
                  }
                >
                  {code}
                </Link>
              ))}
            </span>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:py-10">
        <Outlet />
      </main>

      <footer className="mt-12 border-t border-stone-200/70 bg-sand/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-sm space-y-1.5">
            <p className="heading text-lg">{t("site.name")}</p>
            <p className="text-sm text-stone-600">{t("site.location")}</p>
            <p className="text-sm text-stone-500">{t("site.tagline")}</p>
          </div>
          <div className="flex flex-col gap-1 text-sm text-stone-500 sm:items-end">
            <Link to={localePath(locale, "/terms")} className="text-stone-700 underline-offset-4 hover:underline">
              {t("nav.terms")}
            </Link>
            <span>© {new Date().getFullYear()} {t("site.name")}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
