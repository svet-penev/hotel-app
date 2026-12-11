import { DEFAULT_LOCALE, LOCALES, localePath, stripLocale } from "./i18n";

/** <link rel="alternate" hreflang> descriptors for a public page. */
export function alternateLinks(pathname: string) {
  const bare = stripLocale(pathname);
  return [
    ...LOCALES.map((locale) => ({
      tagName: "link" as const,
      rel: "alternate",
      hrefLang: locale,
      href: localePath(locale, bare),
    })),
    {
      tagName: "link" as const,
      rel: "alternate",
      hrefLang: "x-default",
      href: localePath(DEFAULT_LOCALE, bare),
    },
  ];
}
