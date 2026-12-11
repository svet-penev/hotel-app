import { describe, expect, it } from "vitest";
import { quote, type QuoteInput } from "~/lib/pricing";

const apartment = {
  maxGuests: 4,
  basePriceCents: 10000,
  cleaningFeeCents: 3000,
  minNights: 1,
};

// 2027-07-05 is a Monday.
const summer = {
  startDate: "2027-07-01",
  endDate: "2027-08-31",
  weekdayPriceCents: 15000,
  weekendPriceCents: 18000,
  minNights: null,
};

function input(overrides: Partial<QuoteInput>): QuoteInput {
  return {
    apartment,
    seasons: [],
    discounts: [],
    checkIn: "2027-03-01",
    checkOut: "2027-03-03",
    guests: 2,
    ...overrides,
  };
}

describe("quote", () => {
  it("uses the base price outside any season and adds the cleaning fee", () => {
    expect(quote(input({}))).toMatchObject({
      ok: true,
      subtotalCents: 20000,
      discountCents: 0,
      cleaningFeeCents: 3000,
      totalCents: 23000,
    });
  });

  it("prices Friday and Saturday nights as weekend within a season", () => {
    // Thu 8, Fri 9, Sat 10, Sun 11 July 2027
    const result = quote(
      input({ seasons: [summer], checkIn: "2027-07-08", checkOut: "2027-07-12" }),
    );
    expect(result).toMatchObject({ ok: true });
    if (!result.ok) return;
    expect(result.nights.map((n) => n.priceCents)).toEqual([15000, 18000, 18000, 15000]);
    expect(result.totalCents).toBe(66000 + 3000);
  });

  it("switches price exactly on the season boundary", () => {
    // 30 June (base), 1 July (season, Thursday)
    const result = quote(
      input({ seasons: [summer], checkIn: "2027-06-30", checkOut: "2027-07-02" }),
    );
    if (!result.ok) throw new Error("expected a quote");
    expect(result.nights).toEqual([
      { date: "2027-06-30", priceCents: 10000 },
      { date: "2027-07-01", priceCents: 15000 },
    ]);

    // The season's last night is inclusive
    const end = quote(
      input({ seasons: [summer], checkIn: "2027-08-31", checkOut: "2027-09-02" }),
    );
    if (!end.ok) throw new Error("expected a quote");
    expect(end.nights.map((n) => n.priceCents)).toEqual([15000, 10000]);
  });

  it("prefers the latest-starting season when seasons overlap", () => {
    const holiday = { ...summer, startDate: "2027-07-20", endDate: "2027-07-25", weekdayPriceCents: 25000, weekendPriceCents: 25000 };
    const result = quote(
      input({ seasons: [summer, holiday], checkIn: "2027-07-19", checkOut: "2027-07-21" }),
    );
    if (!result.ok) throw new Error("expected a quote");
    expect(result.nights.map((n) => n.priceCents)).toEqual([15000, 25000]);
  });

  it("applies the highest long-stay discount reached, to nights only", () => {
    const discounts = [
      { minNights: 7, percent: 10 },
      { minNights: 28, percent: 25 },
    ];
    const week = quote(input({ discounts, checkIn: "2027-03-01", checkOut: "2027-03-08" }));
    expect(week).toMatchObject({
      subtotalCents: 70000,
      discountPercent: 10,
      discountCents: 7000,
      totalCents: 70000 - 7000 + 3000,
    });

    const six = quote(input({ discounts, checkIn: "2027-03-01", checkOut: "2027-03-07" }));
    expect(six).toMatchObject({ discountPercent: 0, discountCents: 0 });

    const month = quote(input({ discounts, checkIn: "2027-03-01", checkOut: "2027-03-29" }));
    expect(month).toMatchObject({ discountPercent: 25 });
  });

  it("enforces the apartment's minimum stay", () => {
    expect(
      quote(input({ apartment: { ...apartment, minNights: 3 } })),
    ).toEqual({ ok: false, error: "min_nights", minNights: 3 });
  });

  it("lets the arrival night's season override the minimum stay", () => {
    const strict = { ...summer, minNights: 5 };
    expect(
      quote(input({ seasons: [strict], checkIn: "2027-07-05", checkOut: "2027-07-08" })),
    ).toEqual({ ok: false, error: "min_nights", minNights: 5 });
  });

  it("rejects too many guests", () => {
    expect(quote(input({ guests: 5 }))).toEqual({
      ok: false,
      error: "too_many_guests",
      maxGuests: 4,
    });
  });

  it("rejects invalid, reversed and overlong date ranges", () => {
    expect(quote(input({ checkIn: "2027-02-30" }))).toMatchObject({ error: "invalid_dates" });
    expect(quote(input({ checkIn: "2027-03-03", checkOut: "2027-03-03" }))).toMatchObject({
      error: "invalid_dates",
    });
    expect(quote(input({ checkIn: "2027-03-05", checkOut: "2027-03-03" }))).toMatchObject({
      error: "invalid_dates",
    });
    expect(quote(input({ checkIn: "2027-01-01", checkOut: "2027-06-01" }))).toMatchObject({
      error: "too_long",
    });
  });
});
