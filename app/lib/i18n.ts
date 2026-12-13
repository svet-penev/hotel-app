import { LOCALES, type Locale } from "./locales";
import bg from "~/locales/bg.json";
import en from "~/locales/en.json";
import ro from "~/locales/ro.json";

export { LOCALES, type Locale };
export const DEFAULT_LOCALE: Locale = "en";

export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  bg: "Български",
  ro: "Română",
};

export const INTL_LOCALES: Record<Locale, string> = { en: "en-GB", bg: "bg-BG", ro: "ro-RO" };

type Dictionary = typeof en;
export type MessageKey = keyof Dictionary;

const dictionaries: Record<Locale, Partial<Dictionary>> = { en, bg, ro };

export function isLocale(value: unknown): value is Locale {
  return (LOCALES as readonly unknown[]).includes(value);
}

/**
 * English lives at "/", the others under "/bg" and "/ro". In-app navigation
 * fetches loader data from "<path>.data" (so "/bg" arrives as "/bg.data"),
 * which must still count as Bulgarian.
 */
export function localeFromPath(pathname: string): Locale {
  const first = pathname.split("/")[1]?.replace(/\.data$/, "");
  return isLocale(first) && first !== DEFAULT_LOCALE ? first : DEFAULT_LOCALE;
}

export function stripLocale(pathname: string): string {
  const locale = localeFromPath(pathname);
  if (locale === DEFAULT_LOCALE) return pathname;
  return pathname.slice(locale.length + 1) || "/";
}

/** Prefix a locale-less path ("/apartments/x") for the given locale. */
export function localePath(locale: Locale, path: string): string {
  if (locale === DEFAULT_LOCALE) return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function translator(locale: Locale): Translate {
  return (key, vars) => {
    const template = dictionaries[locale][key] ?? en[key] ?? key;
    if (!vars) return template;
    return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ""));
  };
}

export function formatMoney(cents: number, locale: Locale): string {
  return new Intl.NumberFormat(INTL_LOCALES[locale], {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

/** "2027-07-04" -> "Sun, 4 Jul 2027" in the given language. */
export function formatDate(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** A short date for narrow fields, e.g. "Fri, 18 Dec" */
export function formatDateShort(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

export function monthLabel(yearMonth: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${yearMonth}-01T00:00:00Z`));
}

/** Monday-first short weekday names. */
export function weekdayLabels(locale: Locale): string[] {
  const format = new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    weekday: "short",
    timeZone: "UTC",
  });
  // 2024-01-01 was a Monday
  return Array.from({ length: 7 }, (_, i) => format.format(new Date(Date.UTC(2024, 0, 1 + i))));
}
