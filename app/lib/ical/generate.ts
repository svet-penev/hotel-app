import { mergeNights } from "../dates";

const compact = (date: string) => date.replaceAll("-", "");

/**
 * Build an iCalendar feed that blocks the given nights.
 * Consecutive nights are merged into one all-day event; DTEND is exclusive.
 */
export function generateIcal(options: {
  nights: string[];
  /** Used in UIDs, e.g. "example.com" */
  host: string;
  /** Distinguishes calendars of different apartments in UIDs */
  calendarId: string;
  now?: Date;
}): string {
  const { nights, host, calendarId, now = new Date() } = options;
  const stamp =
    now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${host}//Direct bookings//EN`,
    "CALSCALE:GREGORIAN",
  ];
  for (const range of mergeNights(nights)) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${calendarId}-${compact(range.start)}-${compact(range.end)}@${host}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(range.start)}`,
      `DTEND;VALUE=DATE:${compact(range.end)}`,
      "SUMMARY:Not available",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
