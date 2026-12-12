import { describe, expect, it } from "vitest";
import { clampGuests, MAX_GUESTS } from "~/lib/guests";

describe("clampGuests", () => {
  it("allows at most two guests", () => {
    expect(MAX_GUESTS).toBe(2);
    expect(clampGuests("2")).toBe(2);
    expect(clampGuests("3")).toBe(2);
    expect(clampGuests("20")).toBe(2);
  });

  it("keeps at least one guest and falls back on bad input", () => {
    expect(clampGuests("1")).toBe(1);
    expect(clampGuests("0")).toBe(2);
    expect(clampGuests("-4")).toBe(2);
    expect(clampGuests("abc")).toBe(2);
    expect(clampGuests(null)).toBe(2);
  });

  it("respects a lower limit for one apartment", () => {
    expect(clampGuests("2", 1)).toBe(1);
    expect(clampGuests("5", 6)).toBe(2);
  });
});
