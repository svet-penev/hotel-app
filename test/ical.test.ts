import { describe, expect, it } from "vitest";
import { generateIcal } from "~/lib/ical/generate";
import { eventsToNights, IcalParseError, parseIcal } from "~/lib/ical/parse";

// Shapes taken from the calendars the two channels export.
const AIRBNB = [
  "BEGIN:VCALENDAR",
  "PRODID;X-RICAL-TZSOURCE=TZINFO:-//Airbnb Inc//Hosting Calendar 0.8.8//EN",
  "CALSCALE:GREGORIAN",
  "VERSION:2.0",
  "BEGIN:VEVENT",
  "DTEND;VALUE=DATE:20270705",
  "DTSTART;VALUE=DATE:20270701",
  "UID:1418fb94e984-abc@airbnb.com",
  "DESCRIPTION:Reservation URL: https://www.airbnb.com/hosting/reservations/de",
  " tails/HMABCDEF\\nPhone Number (Last 4 Digits): 1234",
  "SUMMARY:Reserved",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTEND;VALUE=DATE:20270811",
  "DTSTART;VALUE=DATE:20270810",
  "UID:7f662ec65913-def@airbnb.com",
  "SUMMARY:Airbnb (Not available)",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

const BOOKING = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "PRODID:-//admin.booking.com//NONSGML Booking.com//EN",
  "BEGIN:VEVENT",
  "DTSTART;VALUE=DATE:20270920",
  "DTEND;VALUE=DATE:20270923",
  "UID:abcdef0123456789@booking.com",
  "SUMMARY:CLOSED - Not available",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\n");

describe("parseIcal", () => {
  it("reads Airbnb events, including folded lines", () => {
    expect(parseIcal(AIRBNB)).toEqual([
      { uid: "1418fb94e984-abc@airbnb.com", start: "2027-07-01", end: "2027-07-05", summary: "Reserved" },
      { uid: "7f662ec65913-def@airbnb.com", start: "2027-08-10", end: "2027-08-11", summary: "Airbnb (Not available)" },
    ]);
  });

  it("reads Booking.com events with bare newlines", () => {
    expect(parseIcal(BOOKING)).toEqual([
      { uid: "abcdef0123456789@booking.com", start: "2027-09-20", end: "2027-09-23", summary: "CLOSED - Not available" },
    ]);
  });

  it("accepts date-time values and events without DTEND", () => {
    const text = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:a",
      "DTSTART:20270701T140000Z",
      "DTEND:20270703T100000Z",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:b",
      "DTSTART;VALUE=DATE:20270710",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    expect(parseIcal(text).map((e) => [e.start, e.end])).toEqual([
      ["2027-07-01", "2027-07-03"],
      ["2027-07-10", "2027-07-11"],
    ]);
  });

  it("returns no events for an empty calendar", () => {
    expect(parseIcal("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n")).toEqual([]);
  });

  it("throws for anything that is not a calendar", () => {
    expect(() => parseIcal("<html><body>503 Service Unavailable</body></html>")).toThrow(
      IcalParseError,
    );
    expect(() => parseIcal("")).toThrow(IcalParseError);
    // Truncated download
    expect(() => parseIcal("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\n")).toThrow(IcalParseError);
  });
});

describe("eventsToNights", () => {
  it("expands events to nights, end date excluded, clipped to the window", () => {
    const events = parseIcal(AIRBNB);
    expect(eventsToNights(events, "2027-07-03", "2028-01-01")).toEqual([
      "2027-07-03",
      "2027-07-04",
      "2027-08-10",
    ]);
  });
});

describe("generateIcal", () => {
  it("merges consecutive nights into one event and round-trips through the parser", () => {
    const nights = ["2027-07-01", "2027-07-02", "2027-07-03", "2027-07-10"];
    const ics = generateIcal({
      nights,
      host: "example.com",
      calendarId: "apt1",
      now: new Date("2027-01-01T00:00:00Z"),
    });

    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTAMP:20270101T000000Z");

    const events = parseIcal(ics);
    expect(events.map((e) => [e.start, e.end])).toEqual([
      ["2027-07-01", "2027-07-04"],
      ["2027-07-10", "2027-07-11"],
    ]);
    expect(eventsToNights(events, "2027-01-01", "2028-01-01")).toEqual(nights);
  });

  it("produces a valid empty calendar", () => {
    expect(parseIcal(generateIcal({ nights: [], host: "example.com", calendarId: "apt1" }))).toEqual([]);
  });
});
