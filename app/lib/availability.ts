// Everything that reserves or frees nights goes through this module.
//
// The guarantee: `occupied_nights` has PRIMARY KEY (apartment_id, night), and
// every reservation inserts its nights in one D1 batch (a transaction). If any
// night is taken the whole batch rolls back, so two guests can never both get
// the same night, no matter how the requests interleave.

import type { BookingStatus, Channel, Locale, NightSource } from "~/db/schema";
import { nightsBetween } from "./dates";
import type { GuestDetails } from "./guestDetails";

// D1 allows 100 bound parameters per statement; 4 per row.
const ROWS_PER_INSERT = 20;
const IDS_PER_QUERY = 90;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function isNightTakenError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes("UNIQUE constraint failed: occupied_nights");
}

function insertNights(
  db: D1Database,
  apartmentId: number,
  nights: string[],
  source: NightSource,
  ref: { bookingId?: string; blockId?: string; feedId?: number },
  options: { ignoreTaken?: boolean } = {},
): D1PreparedStatement[] {
  const column = ref.bookingId ? "booking_id" : ref.blockId ? "block_id" : "feed_id";
  const refValue = ref.bookingId ?? ref.blockId ?? ref.feedId ?? null;
  const verb = options.ignoreTaken ? "INSERT OR IGNORE" : "INSERT";
  return chunk(nights, ROWS_PER_INSERT).map((part) =>
    db
      .prepare(
        `${verb} INTO occupied_nights (apartment_id, night, source, ${column}) VALUES ${part
          .map(() => "(?, ?, ?, ?)")
          .join(", ")}`,
      )
      .bind(...part.flatMap((night) => [apartmentId, night, source, refValue])),
  );
}

export interface NewBooking {
  id: string;
  apartmentId: number;
  checkIn: string;
  checkOut: string;
  guests: number;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  locale: Locale;
  totalCents: number;
  priceBreakdown: string;
  holdExpiresAt: number;
  cancelToken: string;
  /** Guest register and invoice details, saved with the booking */
  details?: GuestDetails;
}

function insertDetails(db: D1Database, bookingId: string, d: GuestDetails) {
  return db
    .prepare(
      `INSERT INTO booking_details
         (booking_id, first_name, middle_name, last_name, birth_date, nationality, egn,
          id_number, address, arrival_time, guest_notes, invoice_wanted, invoice_company,
          invoice_eik, invoice_vat, invoice_address, invoice_manager)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      bookingId, d.firstName, d.middleName, d.lastName, d.birthDate, d.nationality, d.egn,
      d.idNumber, d.address, d.arrivalTime, d.guestNotes, d.invoiceWanted ? 1 : 0, d.invoiceCompany,
      d.invoiceEik, d.invoiceVat, d.invoiceAddress, d.invoiceManager,
    );
}

/**
 * Create a pending booking and take its nights, atomically.
 * Returns `unavailable` when at least one night is already taken.
 */
export async function holdBooking(
  db: D1Database,
  booking: NewBooking,
): Promise<{ ok: true } | { ok: false; error: "unavailable" }> {
  const nights = nightsBetween(booking.checkIn, booking.checkOut);
  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO bookings
             (id, apartment_id, check_in, check_out, status, guests, guest_name,
              guest_email, guest_phone, locale, total_cents, price_breakdown,
              hold_expires_at, cancel_token)
           VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          booking.id,
          booking.apartmentId,
          booking.checkIn,
          booking.checkOut,
          booking.guests,
          booking.guestName,
          booking.guestEmail,
          booking.guestPhone,
          booking.locale,
          booking.totalCents,
          booking.priceBreakdown,
          booking.holdExpiresAt,
          booking.cancelToken,
        ),
      ...insertNights(db, booking.apartmentId, nights, "direct", {
        bookingId: booking.id,
      }),
      ...(booking.details ? [insertDetails(db, booking.id, booking.details)] : []),
    ]);
    return { ok: true };
  } catch (error) {
    if (isNightTakenError(error)) return { ok: false, error: "unavailable" };
    throw error;
  }
}

/**
 * Free a booking's nights and mark it cancelled or expired.
 * `expired` only applies to unpaid holds; a paid booking can only be cancelled.
 * Returns false when the booking was not in a state that allows the change.
 */
export async function releaseBooking(
  db: D1Database,
  bookingId: string,
  status: Extract<BookingStatus, "cancelled" | "expired">,
  nowSec: number = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  const from = status === "expired" ? `('pending')` : `('pending', 'confirmed')`;
  const [update] = await db.batch([
    db
      .prepare(
        `UPDATE bookings
            SET status = ?, cancelled_at = ?
          WHERE id = ? AND status IN ${from}`,
      )
      .bind(status, status === "cancelled" ? nowSec : null, bookingId),
    // Only frees the nights if the booking really is released now.
    db
      .prepare(
        `DELETE FROM occupied_nights
          WHERE booking_id IN
            (SELECT id FROM bookings WHERE id = ? AND status IN ('cancelled', 'expired'))`,
      )
      .bind(bookingId),
  ]);
  return update.meta.changes > 0;
}

/** Release unpaid holds whose payment window has passed. Returns how many. */
export async function expireStaleHolds(
  db: D1Database,
  nowSec: number = Math.floor(Date.now() / 1000),
): Promise<number> {
  const stale = `SELECT id FROM bookings WHERE status = 'pending' AND hold_expires_at < ?`;
  const [, update] = await db.batch([
    db
      .prepare(`DELETE FROM occupied_nights WHERE booking_id IN (${stale})`)
      .bind(nowSec),
    db
      .prepare(
        `UPDATE bookings SET status = 'expired'
          WHERE status = 'pending' AND hold_expires_at < ?`,
      )
      .bind(nowSec),
  ]);
  return update.meta.changes;
}

export type ConfirmResult =
  | "confirmed"
  | "already_confirmed"
  /** Paid, but the nights are gone: the payment must be refunded. */
  | "needs_refund"
  | "not_found";

/**
 * Mark a booking as paid. Safe to call more than once for the same payment.
 * If the hold had already expired, tries to take the nights again; when
 * someone else has them by now the caller must refund.
 */
export async function confirmBooking(
  db: D1Database,
  bookingId: string,
  payment: { stripeSessionId: string; stripePaymentIntentId: string | null },
): Promise<ConfirmResult> {
  const setPaid = `status = 'confirmed', stripe_session_id = ?, stripe_payment_intent_id = ?`;

  const paid = await db
    .prepare(`UPDATE bookings SET ${setPaid} WHERE id = ? AND status = 'pending'`)
    .bind(payment.stripeSessionId, payment.stripePaymentIntentId, bookingId)
    .run();
  if (paid.meta.changes > 0) return "confirmed";

  const booking = await db
    .prepare(
      `SELECT apartment_id AS apartmentId, check_in AS checkIn,
              check_out AS checkOut, status
         FROM bookings WHERE id = ?`,
    )
    .bind(bookingId)
    .first<{
      apartmentId: number;
      checkIn: string;
      checkOut: string;
      status: BookingStatus;
    }>();
  if (!booking) return "not_found";
  if (booking.status === "confirmed") return "already_confirmed";

  // Expired or cancelled before the payment landed: record the payment so it
  // can be refunded, then try to win the nights back.
  await db
    .prepare(
      `UPDATE bookings SET stripe_session_id = ?, stripe_payment_intent_id = ?
        WHERE id = ?`,
    )
    .bind(payment.stripeSessionId, payment.stripePaymentIntentId, bookingId)
    .run();
  if (booking.status !== "expired") return "needs_refund";

  try {
    const [revived] = await db.batch([
      db
        .prepare(
          `UPDATE bookings SET status = 'confirmed' WHERE id = ? AND status = 'expired'`,
        )
        .bind(bookingId),
      ...insertNights(
        db,
        booking.apartmentId,
        nightsBetween(booking.checkIn, booking.checkOut),
        "direct",
        { bookingId },
      ),
    ]);
    if (revived.meta.changes > 0) return "confirmed";
    // The status changed under us (e.g. cancelled meanwhile): undo the nights.
    await db
      .prepare(
        `DELETE FROM occupied_nights
          WHERE booking_id IN (SELECT id FROM bookings WHERE id = ? AND status != 'confirmed')`,
      )
      .bind(bookingId)
      .run();
  } catch (error) {
    if (!isNightTakenError(error)) throw error;
  }

  // Either the nights belong to someone else, or a duplicate delivery of the
  // same webhook revived the booking first. The status tells which.
  const after = await db
    .prepare(`SELECT status FROM bookings WHERE id = ?`)
    .bind(bookingId)
    .first<{ status: BookingStatus }>();
  return after?.status === "confirmed" ? "already_confirmed" : "needs_refund";
}

/** Block dates by hand (owner stay, maintenance). Dates: start inclusive, end exclusive. */
export async function createManualBlock(
  db: D1Database,
  block: { id: string; apartmentId: number; startDate: string; endDate: string; note: string },
): Promise<{ ok: true } | { ok: false; error: "unavailable" }> {
  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO manual_blocks (id, apartment_id, start_date, end_date, note)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(block.id, block.apartmentId, block.startDate, block.endDate, block.note),
      ...insertNights(
        db,
        block.apartmentId,
        nightsBetween(block.startDate, block.endDate),
        "manual",
        { blockId: block.id },
      ),
    ]);
    return { ok: true };
  } catch (error) {
    if (isNightTakenError(error)) return { ok: false, error: "unavailable" };
    throw error;
  }
}

export async function deleteManualBlock(db: D1Database, blockId: string): Promise<void> {
  await db.batch([
    db.prepare(`DELETE FROM occupied_nights WHERE block_id = ?`).bind(blockId),
    db.prepare(`DELETE FROM manual_blocks WHERE id = ?`).bind(blockId),
  ]);
}

/** Occupied nights of an apartment in [from, to), whatever the source. */
export async function getOccupiedNights(
  db: D1Database,
  apartmentId: number,
  from: string,
  to: string,
): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT night FROM occupied_nights
        WHERE apartment_id = ? AND night >= ? AND night < ?
        ORDER BY night`,
    )
    .bind(apartmentId, from, to)
    .all<{ night: string }>();
  return results.map((row) => row.night);
}

/**
 * Nights to publish in the calendar a channel reads from us: confirmed direct
 * bookings, manual blocks and the *other* channel's nights. The channel's own
 * nights are left out so it never sees its reservations echoed back.
 */
export async function getExportNights(
  db: D1Database,
  feed: { apartmentId: number; channel: Channel },
  from: string,
): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT o.night
         FROM occupied_nights o
         LEFT JOIN bookings b ON b.id = o.booking_id
        WHERE o.apartment_id = ? AND o.night >= ? AND o.source != ?
          AND (o.source != 'direct' OR b.status = 'confirmed')
        ORDER BY o.night`,
    )
    .bind(feed.apartmentId, from, feed.channel)
    .all<{ night: string }>();
  return results.map((row) => row.night);
}

export interface FeedConflict {
  night: string;
  existingSource: NightSource;
  existingBookingId: string | null;
}

/**
 * Replace the nights a channel's calendar occupies with a freshly imported set.
 *
 * - Nights already held by someone else are never overwritten; they are
 *   recorded as conflicts for the owner to resolve.
 * - An unpaid hold loses to a real channel reservation: it is expired, and if
 *   the guest still pays, `confirmBooking` reports `needs_refund`.
 *
 * Returns the conflicts that are new since the previous import.
 */
export async function applyFeedNights(
  db: D1Database,
  feed: { id: number; apartmentId: number; channel: Channel },
  importedNights: string[],
  todayDate: string,
): Promise<{ newConflicts: FeedConflict[] }> {
  const incoming = [...new Set(importedNights)].filter((n) => n >= todayDate).sort();
  const incomingSet = new Set(incoming);

  const { results: pendingNights } = await db
    .prepare(
      `SELECT o.night, o.booking_id AS bookingId
         FROM occupied_nights o
         JOIN bookings b ON b.id = o.booking_id
        WHERE o.apartment_id = ? AND b.status = 'pending' AND o.night >= ?`,
    )
    .bind(feed.apartmentId, todayDate)
    .all<{ night: string; bookingId: string }>();
  const holdsToExpire = [
    ...new Set(
      pendingNights.filter((row) => incomingSet.has(row.night)).map((row) => row.bookingId),
    ),
  ];

  await db.batch([
    ...holdsToExpire.flatMap((bookingId) => [
      db
        .prepare(`UPDATE bookings SET status = 'expired' WHERE id = ? AND status = 'pending'`)
        .bind(bookingId),
      db
        .prepare(
          `DELETE FROM occupied_nights
            WHERE booking_id IN (SELECT id FROM bookings WHERE id = ? AND status = 'expired')`,
        )
        .bind(bookingId),
    ]),
    db.prepare(`DELETE FROM occupied_nights WHERE feed_id = ?`).bind(feed.id),
    ...insertNights(db, feed.apartmentId, incoming, feed.channel, { feedId: feed.id }, {
      ignoreTaken: true,
    }),
  ]);

  // Whatever is still held by someone else on an imported night is a conflict.
  const { results: others } = await db
    .prepare(
      `SELECT night, source AS existingSource, booking_id AS existingBookingId
         FROM occupied_nights
        WHERE apartment_id = ? AND night >= ?
          AND (feed_id IS NULL OR feed_id != ?)`,
    )
    .bind(feed.apartmentId, todayDate, feed.id)
    .all<FeedConflict>();
  const conflicts = others.filter((row) => incomingSet.has(row.night));
  const conflictNights = new Set(conflicts.map((c) => c.night));

  const newConflicts: FeedConflict[] = [];
  for (const conflict of conflicts) {
    // Insert, or re-open a conflict that had been resolved earlier.
    const row = await db
      .prepare(
        `INSERT INTO sync_conflicts
           (apartment_id, night, feed_id, existing_source, existing_booking_id)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (apartment_id, night, feed_id) DO UPDATE
           SET resolved_at = NULL, detected_at = unixepoch(),
               existing_source = excluded.existing_source,
               existing_booking_id = excluded.existing_booking_id
           WHERE sync_conflicts.resolved_at IS NOT NULL
         RETURNING night`,
      )
      .bind(
        feed.apartmentId,
        conflict.night,
        feed.id,
        conflict.existingSource,
        conflict.existingBookingId,
      )
      .first();
    if (row) newConflicts.push(conflict);
  }

  // Conflicts that no longer exist (one side cancelled) resolve themselves.
  const { results: open } = await db
    .prepare(`SELECT id, night FROM sync_conflicts WHERE feed_id = ? AND resolved_at IS NULL`)
    .bind(feed.id)
    .all<{ id: number; night: string }>();
  const resolved = open.filter((c) => !conflictNights.has(c.night)).map((c) => c.id);
  for (const ids of chunk(resolved, IDS_PER_QUERY)) {
    await db
      .prepare(
        `UPDATE sync_conflicts SET resolved_at = unixepoch()
          WHERE id IN (${ids.map(() => "?").join(", ")})`,
      )
      .bind(...ids)
      .run();
  }

  return { newConflicts };
}
