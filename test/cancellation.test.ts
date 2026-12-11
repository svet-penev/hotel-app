import { describe, expect, it } from "vitest";
import { cancellationTerms } from "~/lib/cancellation";

const booking = {
  status: "confirmed" as const,
  checkIn: "2027-07-20",
  totalCents: 50000,
  refundedCents: 0,
};

describe("cancellationTerms", () => {
  it("refunds in full up to and including the last free day", () => {
    expect(cancellationTerms(booking, "2027-07-01", 7)).toEqual({
      canCancel: true,
      refundCents: 50000,
      freeUntil: "2027-07-13",
    });
    expect(cancellationTerms(booking, "2027-07-13", 7).refundCents).toBe(50000);
  });

  it("refunds nothing after the free period, but still allows cancelling", () => {
    expect(cancellationTerms(booking, "2027-07-14", 7)).toMatchObject({
      canCancel: true,
      refundCents: 0,
    });
    expect(cancellationTerms(booking, "2027-07-19", 7)).toMatchObject({
      canCancel: true,
      refundCents: 0,
    });
  });

  it("does not allow online cancellation from the arrival day on", () => {
    expect(cancellationTerms(booking, "2027-07-20", 7)).toMatchObject({
      canCancel: false,
      refundCents: 0,
    });
  });

  it("only applies to confirmed bookings", () => {
    for (const status of ["pending", "cancelled", "expired"] as const) {
      expect(cancellationTerms({ ...booking, status }, "2027-07-01", 7)).toMatchObject({
        canCancel: false,
        refundCents: 0,
      });
    }
  });

  it("never refunds more than what is left", () => {
    expect(
      cancellationTerms({ ...booking, refundedCents: 20000 }, "2027-07-01", 7).refundCents,
    ).toBe(30000);
  });

  it("supports a zero-day policy (free until the day before arrival)", () => {
    expect(cancellationTerms(booking, "2027-07-19", 0).refundCents).toBe(50000);
  });
});
