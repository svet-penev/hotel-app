import { addDays, diffDays, isValidDate, nightsBetween } from "../dates";

export interface IcalEvent {
  uid: string;
  /** First occupied night */
  start: string;
  /** Exclusive, i.e. the check-out date */
  end: string;
  summary: string;
}

export class IcalParseError extends Error {}

/** "20260704" or "20260704T140000Z" -> "2026-07-04" */
function parseIcalDate(value: string): string | null {
  const match = /^(\d{4})(\d{2})(\d{2})/.exec(value.trim());
  if (!match) return null;
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  return isValidDate(date) ? date : null;
}

/**
 * Parse the VEVENTs of an iCalendar file into date ranges.
 * Throws IcalParseError when the text is not a calendar at all, so callers
 * can tell "no bookings" apart from "got an error page instead of a feed".
 */
export function parseIcal(text: string): IcalEvent[] {
  if (!/BEGIN:VCALENDAR/i.test(text) || !/END:VCALENDAR/i.test(text)) {
    throw new IcalParseError("Not an iCalendar file");
  }

  // Unfold: a line starting with space/tab continues the previous one.
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");

  const events: IcalEvent[] = [];
  let current: Record<string, string> | null = null;

  for (const line of lines) {
    const upper = line.trim().toUpperCase();
    if (upper === "BEGIN:VEVENT") {
      current = {};
      continue;
    }
    if (upper === "END:VEVENT") {
      if (current) {
        const start = parseIcalDate(current.DTSTART ?? "");
        if (start) {
          let end = parseIcalDate(current.DTEND ?? "") ?? addDays(start, 1);
          // A zero-length or inverted event still blocks its start night.
          if (diffDays(start, end) < 1) end = addDays(start, 1);
          events.push({
            uid: current.UID ?? "",
            start,
            end,
            summary: current.SUMMARY ?? "",
          });
        }
      }
      current = null;
      continue;
    }
    if (!current) continue;

    const colon = line.indexOf(":");
    if (colon === -1) continue;
    // "DTSTART;VALUE=DATE" -> "DTSTART"
    const name = line.slice(0, colon).split(";")[0].trim().toUpperCase();
    current[name] = line.slice(colon + 1).trim();
  }

  return events;
}

/**
 * Expand events into the set of nights they occupy within [from, to).
 * The window keeps a malformed multi-year event from creating thousands of rows.
 */
export function eventsToNights(
  events: IcalEvent[],
  from: string,
  to: string,
): string[] {
  const nights = new Set<string>();
  for (const event of events) {
    const start = event.start < from ? from : event.start;
    const end = event.end > to ? to : event.end;
    if (start >= end) continue;
    for (const night of nightsBetween(start, end)) nights.add(night);
  }
  return [...nights].sort();
}
