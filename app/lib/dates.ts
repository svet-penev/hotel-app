// Calendar-date helpers. Dates are "YYYY-MM-DD" strings and all arithmetic
// is done in UTC so it never depends on the server's time zone or DST.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

export const SITE_TIME_ZONE = "Europe/Sofia";

export function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  return formatDate(toUtc(value)) === value;
}

function toUtc(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return formatDate(new Date(toUtc(date).getTime() + days * DAY_MS));
}

export function diffDays(from: string, to: string): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / DAY_MS);
}

/** 0 = Sunday … 6 = Saturday */
export function dayOfWeek(date: string): number {
  return toUtc(date).getUTCDay();
}

/** Friday and Saturday nights are priced as weekend. */
export function isWeekendNight(date: string): boolean {
  const day = dayOfWeek(date);
  return day === 5 || day === 6;
}

/** Nights of a stay: check-in inclusive, check-out exclusive. */
export function nightsBetween(checkIn: string, checkOut: string): string[] {
  const count = diffDays(checkIn, checkOut);
  const nights: string[] = [];
  for (let i = 0; i < count; i++) nights.push(addDays(checkIn, i));
  return nights;
}

/** Today's calendar date where the apartments are. */
export function today(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SITE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Merge a set of nights into [start, endExclusive) ranges. */
export function mergeNights(
  nights: Iterable<string>,
): { start: string; end: string }[] {
  const sorted = [...new Set(nights)].sort();
  const ranges: { start: string; end: string }[] = [];
  for (const night of sorted) {
    const last = ranges[ranges.length - 1];
    if (last && last.end === night) last.end = addDays(night, 1);
    else ranges.push({ start: night, end: addDays(night, 1) });
  }
  return ranges;
}
