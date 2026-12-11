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
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <Link to={localePath(locale, "/")} className="text-lg font-bold text-brand-700">
            {t("site.name")}
          </Link>
          <nav className="flex items-center gap-5 text-sm">
            <Link to={localePath(locale, "/")} className="hover:text-brand-700">
              {t("nav.apartments")}
            </Link>
            <Link to={localePath(locale, "/terms")} className="hover:text-brand-700">
              {t("nav.terms")}
            </Link>
            <span className="flex gap-1" aria-label="Language">
              {LOCALES.map((code) => (
                <Link
                  key={code}
                  to={localePath(code, barePath) + search}
                  hrefLang={code}
                  title={LOCALE_NAMES[code]}
                  className={
                    code === locale
                      ? "rounded-md bg-brand-600 px-2 py-1 text-xs font-semibold uppercase text-white"
                      : "rounded-md px-2 py-1 text-xs font-semibold uppercase text-stone-500 hover:bg-stone-100"
                  }
                >
                  {code}
                </Link>
              ))}
            </span>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-stone-500">
          © {new Date().getFullYear()} {t("site.name")} ·{" "}
          <Link to={localePath(locale, "/terms")} className="underline">
            {t("nav.terms")}
          </Link>
        </div>
      </footer>
    </div>
  );
}
