import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import {
  applyFeedNights,
  confirmBooking,
  createManualBlock,
  deleteManualBlock,
  expireStaleHolds,
  getExportNights,
  getOccupiedNights,
  holdBooking,
  releaseBooking,
} from "~/lib/availability";
import { booking, createApartment, createFeed, nightsOf, statusOf } from "./helpers";

const payment = { stripeSessionId: "cs_test_1", stripePaymentIntentId: "pi_test_1" };

describe("holdBooking", () => {
  it("takes every night of the stay, check-out excluded", async () => {
    const apt = await createApartment();
    const result = await holdBooking(env.DB, booking(apt, "2027-07-01", "2027-07-04"));

    expect(result).toEqual({ ok: true });
    expect(await getOccupiedNights(env.DB, apt, "2027-06-01", "2027-08-01")).toEqual([
      "2027-07-01",
      "2027-07-02",
      "2027-07-03",
    ]);
  });

  it("rejects an overlapping stay and leaves nothing behind", async () => {
    const apt = await createApartment();
    await holdBooking(env.DB, booking(apt, "2027-07-01", "2027-07-04"));

    const second = booking(apt, "2027-06-29", "2027-07-02");
    expect(await holdBooking(env.DB, second)).toEqual({ ok: false, error: "unavailable" });

    // Rolled back completely: no booking row and no stray nights.
    expect(await statusOf(second.id)).toBeUndefined();
    expect(await nightsOf(apt)).toHaveLength(3);
  });

  it("allows back-to-back stays (check-out day = next check-in day)", async () => {
    const apt = await createApartment();
    await holdBooking(env.DB, booking(apt, "2027-07-01", "2027-07-04"));
    expect(await holdBooking(env.DB, booking(apt, "2027-07-04", "2027-07-06"))).toEqual({
      ok: true,
    });
  });

  it("lets exactly one of many simultaneous requests win", async () => {
    const apt = await createApartment();
    const attempts = Array.from({ length: 8 }, () =>
      holdBooking(env.DB, booking(apt, "2027-08-10", "2027-08-15")),
    );
    const results = await Promise.all(attempts);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await nightsOf(apt)).toHaveLength(5);
  });

  it("keeps apartments independent", async () => {
    const a = await createApartment("a");
    const b = await createApartment("b");
    await holdBooking(env.DB, booking(a, "2027-07-01", "2027-07-04"));
    expect(await holdBooking(env.DB, booking(b, "2027-07-01", "2027-07-04"))).toEqual({
      ok: true,
    });
  });

  it("handles stays longer than one insert chunk", async () => {
    const apt = await createApartment();
    await holdBooking(env.DB, booking(apt, "2027-01-01", "2027-03-02"));
    expect(await nightsOf(apt)).toHaveLength(60);
  });
});

describe("release and expiry", () => {
  it("frees the nights when a booking is cancelled", async () => {
    const apt = await createApartment();
    const b = booking(apt, "2027-07-01", "2027-07-04");
    await holdBooking(env.DB, b);

    expect(await releaseBooking(env.DB, b.id, "cancelled")).toBe(true);
    expect(await statusOf(b.id)).toBe("cancelled");
    expect(await nightsOf(apt)).toEqual([]);
    // Second cancel is a no-op
    expect(await releaseBooking(env.DB, b.id, "cancelled")).toBe(false);
  });

  it("never expires a paid booking (late 'session expired' webhook)", async () => {
    const apt = await createApartment();
    const b = booking(apt, "2027-07-01", "2027-07-04");
    await holdBooking(env.DB, b);
    await confirmBooking(env.DB, b.id, payment);

    expect(await releaseBooking(env.DB, b.id, "expired")).toBe(false);
    expect(await statusOf(b.id)).toBe("confirmed");
    expect(await nightsOf(apt)).toHaveLength(3);
  });

  it("expires only unpaid holds past their deadline", async () => {
    const apt = await createApartment();
    const stale = booking(apt, "2027-07-01", "2027-07-03", { holdExpiresAt: 1000 });
    const fresh = booking(apt, "2027-07-05", "2027-07-07", { holdExpiresAt: 5000 });
    const paid = booking(apt, "2027-07-10", "2027-07-12", { holdExpiresAt: 1000 });
    for (const b of [stale, fresh, paid]) await holdBooking(env.DB, b);
    await confirmBooking(env.DB, paid.id, payment);

    expect(await expireStaleHolds(env.DB, 2000)).toBe(1);
    expect(await statusOf(stale.id)).toBe("expired");
    expect(await statusOf(fresh.id)).toBe("pending");
    expect(await statusOf(paid.id)).toBe("confirmed");
    expect((await nightsOf(apt)).map((n) => n.night)).toEqual([
      "2027-07-05",
      "2027-07-06",
      "2027-07-10",
      "2027-07-11",
    ]);
  });
});

describe("confirmBooking", () => {
  it("confirms a pending booking and is idempotent", async () => {
    const apt = await createApartment();
    const b = booking(apt, "2027-07-01", "2027-07-04");
    await holdBooking(env.DB, b);

    expect(await confirmBooking(env.DB, b.id, payment)).toBe("confirmed");
    expect(await confirmBooking(env.DB, b.id, payment)).toBe("already_confirmed");
    expect(await nightsOf(apt)).toHaveLength(3);
  });

  it("revives an expired hold when the nights are still free", async () => {
    const apt = await createApartment();
    const b = booking(apt, "2027-07-01", "2027-07-04", { holdExpiresAt: 1000 });
    await holdBooking(env.DB, b);
    await expireStaleHolds(env.DB, 2000);

    expect(await confirmBooking(env.DB, b.id, payment)).toBe("confirmed");
    expect(await statusOf(b.id)).toBe("confirmed");
    expect(await nightsOf(apt)).toHaveLength(3);
    // A duplicate webhook must not turn into a refund
    expect(await confirmBooking(env.DB, b.id, payment)).toBe("already_confirmed");
  });

  it("asks for a refund when a late payment finds the nights taken", async () => {
    const apt = await createApartment();
    const late = booking(apt, "2027-07-01", "2027-07-04", { holdExpiresAt: 1000 });
    await holdBooking(env.DB, late);
    await expireStaleHolds(env.DB, 2000);
    const winner = booking(apt, "2027-07-02", "2027-07-05");
    await holdBooking(env.DB, winner);

    expect(await confirmBooking(env.DB, late.id, payment)).toBe("needs_refund");
    expect(await statusOf(late.id)).toBe("expired");
    // The winner's nights are untouched
    expect((await nightsOf(apt)).map((n) => n.night)).toEqual([
      "2027-07-02",
      "2027-07-03",
      "2027-07-04",
    ]);
  });

  it("asks for a refund when the booking was cancelled", async () => {
    const apt = await createApartment();
    const b = booking(apt, "2027-07-01", "2027-07-04");
    await holdBooking(env.DB, b);
    await releaseBooking(env.DB, b.id, "cancelled");

    expect(await confirmBooking(env.DB, b.id, payment)).toBe("needs_refund");
    expect(await nightsOf(apt)).toEqual([]);
  });

  it("reports unknown bookings", async () => {
    expect(await confirmBooking(env.DB, "nope", payment)).toBe("not_found");
  });
});

describe("manual blocks", () => {
  it("blocks and unblocks dates", async () => {
    const apt = await createApartment();
    const block = { id: "blk1", apartmentId: apt, startDate: "2027-07-01", endDate: "2027-07-03", note: "" };
    expect(await createManualBlock(env.DB, block)).toEqual({ ok: true });
    expect(await holdBooking(env.DB, booking(apt, "2027-07-02", "2027-07-05"))).toEqual({
      ok: false,
      error: "unavailable",
    });

    await deleteManualBlock(env.DB, "blk1");
    expect(await nightsOf(apt)).toEqual([]);
  });

  it("cannot block dates that are already booked", async () => {
    const apt = await createApartment();
    await holdBooking(env.DB, booking(apt, "2027-07-01", "2027-07-04"));
    expect(
      await createManualBlock(env.DB, {
        id: "blk2", apartmentId: apt, startDate: "2027-07-03", endDate: "2027-07-06", note: "",
      }),
    ).toEqual({ ok: false, error: "unavailable" });
  });
});

describe("applyFeedNights", () => {
  const TODAY = "2027-06-01";

  it("blocks imported nights and replaces them on the next import", async () => {
    const apt = await createApartment();
    const feed = await createFeed(apt, "airbnb");

    await applyFeedNights(env.DB, feed, ["2027-07-01", "2027-07-02"], TODAY);
    expect(await nightsOf(apt)).toEqual([
      { night: "2027-07-01", source: "airbnb" },
      { night: "2027-07-02", source: "airbnb" },
    ]);
    expect(await holdBooking(env.DB, booking(apt, "2027-07-02", "2027-07-04"))).toEqual({
      ok: false,
      error: "unavailable",
    });

    // The Airbnb guest cancelled and someone else booked later dates
    await applyFeedNights(env.DB, feed, ["2027-07-10"], TODAY);
    expect(await nightsOf(apt)).toEqual([{ night: "2027-07-10", source: "airbnb" }]);
  });

  it("ignores nights in the past", async () => {
    const apt = await createApartment();
    const feed = await createFeed(apt, "booking");
    await applyFeedNights(env.DB, feed, ["2027-05-30", "2027-06-01"], TODAY);
    expect(await nightsOf(apt)).toEqual([{ night: "2027-06-01", source: "booking" }]);
  });

  it("records a conflict instead of overwriting a confirmed booking", async () => {
    const apt = await createApartment();
    const feed = await createFeed(apt, "airbnb");
    const b = booking(apt, "2027-07-01", "2027-07-03");
    await holdBooking(env.DB, b);
    await confirmBooking(env.DB, b.id, payment);

    const first = await applyFeedNights(env.DB, feed, ["2027-07-02", "2027-07-03"], TODAY);
    expect(first.newConflicts).toEqual([
      { night: "2027-07-02", existingSource: "direct", existingBookingId: b.id },
    ]);
    expect(await nightsOf(apt)).toEqual([
      { night: "2027-07-01", source: "direct" },
      { night: "2027-07-02", source: "direct" },
      { night: "2027-07-03", source: "airbnb" },
    ]);

    // The same conflict is reported once, not on every sync
    const again = await applyFeedNights(env.DB, feed, ["2027-07-02", "2027-07-03"], TODAY);
    expect(again.newConflicts).toEqual([]);
  });

  it("resolves a conflict once one side goes away, and re-opens it if it returns", async () => {
    const apt = await createApartment();
    const feed = await createFeed(apt, "airbnb");
    const b = booking(apt, "2027-07-01", "2027-07-03");
    await holdBooking(env.DB, b);
    await confirmBooking(env.DB, b.id, payment);
    await applyFeedNights(env.DB, feed, ["2027-07-02"], TODAY);

    const open = () =>
      env.DB.prepare(`SELECT COUNT(*) AS n FROM sync_conflicts WHERE resolved_at IS NULL`).first<{
        n: number;
      }>();
    expect((await open())!.n).toBe(1);

    await applyFeedNights(env.DB, feed, [], TODAY);
    expect((await open())!.n).toBe(0);

    const back = await applyFeedNights(env.DB, feed, ["2027-07-02"], TODAY);
    expect(back.newConflicts).toHaveLength(1);
    expect((await open())!.n).toBe(1);
  });

  it("expires an unpaid hold in favour of a channel reservation", async () => {
    const apt = await createApartment();
    const feed = await createFeed(apt, "booking");
    const hold = booking(apt, "2027-07-01", "2027-07-04");
    await holdBooking(env.DB, hold);

    const { newConflicts } = await applyFeedNights(env.DB, feed, ["2027-07-03"], TODAY);

    expect(newConflicts).toEqual([]);
    expect(await statusOf(hold.id)).toBe("expired");
    expect(await nightsOf(apt)).toEqual([{ night: "2027-07-03", source: "booking" }]);
    // If the guest pays anyway, the money goes back
    expect(await confirmBooking(env.DB, hold.id, payment)).toBe("needs_refund");
  });

  it("keeps two channels from overwriting each other", async () => {
    const apt = await createApartment();
    const airbnb = await createFeed(apt, "airbnb");
    const bookingCom = await createFeed(apt, "booking");
    await applyFeedNights(env.DB, airbnb, ["2027-07-01"], TODAY);

    const { newConflicts } = await applyFeedNights(env.DB, bookingCom, ["2027-07-01"], TODAY);
    expect(newConflicts).toEqual([
      { night: "2027-07-01", existingSource: "airbnb", existingBookingId: null },
    ]);
    expect(await nightsOf(apt)).toEqual([{ night: "2027-07-01", source: "airbnb" }]);
  });
});

describe("getExportNights", () => {
  it("publishes confirmed bookings, manual blocks and the other channel only", async () => {
    const apt = await createApartment();
    const airbnb = await createFeed(apt, "airbnb");
    const bookingCom = await createFeed(apt, "booking");

    const paid = booking(apt, "2027-07-01", "2027-07-02");
    const unpaid = booking(apt, "2027-07-03", "2027-07-04");
    await holdBooking(env.DB, paid);
    await holdBooking(env.DB, unpaid);
    await confirmBooking(env.DB, paid.id, payment);
    await createManualBlock(env.DB, {
      id: "blk", apartmentId: apt, startDate: "2027-07-05", endDate: "2027-07-06", note: "",
    });
    await applyFeedNights(env.DB, airbnb, ["2027-07-07"], "2027-06-01");
    await applyFeedNights(env.DB, bookingCom, ["2027-07-09"], "2027-06-01");

    expect(await getExportNights(env.DB, airbnb, "2027-06-01")).toEqual([
      "2027-07-01",
      "2027-07-05",
      "2027-07-09",
    ]);
    expect(await getExportNights(env.DB, bookingCom, "2027-06-01")).toEqual([
      "2027-07-01",
      "2027-07-05",
      "2027-07-07",
    ]);
  });
});
