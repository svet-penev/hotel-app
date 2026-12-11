import { env } from "cloudflare:test";
import type { Channel } from "~/db/schema";
import type { NewBooking } from "~/lib/availability";

export async function createApartment(slug = "sea-view"): Promise<number> {
  const row = await env.DB.prepare(
    `INSERT INTO apartments (slug, max_guests, base_price_cents, cleaning_fee_cents, min_nights)
     VALUES (?, 4, 10000, 3000, 1) RETURNING id`,
  )
    .bind(slug)
    .first<{ id: number }>();
  return row!.id;
}

export async function createFeed(apartmentId: number, channel: Channel) {
  const row = await env.DB.prepare(
    `INSERT INTO ical_feeds (apartment_id, channel, import_url, export_token)
     VALUES (?, ?, ?, ?) RETURNING id`,
  )
    .bind(apartmentId, channel, `https://${channel}.test/cal.ics`, crypto.randomUUID())
    .first<{ id: number }>();
  return { id: row!.id, apartmentId, channel };
}

export function booking(
  apartmentId: number,
  checkIn: string,
  checkOut: string,
  overrides: Partial<NewBooking> = {},
): NewBooking {
  return {
    id: crypto.randomUUID(),
    apartmentId,
    checkIn,
    checkOut,
    guests: 2,
    guestName: "Test Guest",
    guestEmail: "guest@example.com",
    guestPhone: "",
    locale: "en",
    totalCents: 23000,
    priceBreakdown: "{}",
    holdExpiresAt: 2_000_000_000,
    cancelToken: crypto.randomUUID(),
    ...overrides,
  };
}

export async function statusOf(bookingId: string): Promise<string | undefined> {
  const row = await env.DB.prepare(`SELECT status FROM bookings WHERE id = ?`)
    .bind(bookingId)
    .first<{ status: string }>();
  return row?.status;
}

export async function nightsOf(apartmentId: number) {
  const { results } = await env.DB.prepare(
    `SELECT night, source FROM occupied_nights WHERE apartment_id = ? ORDER BY night`,
  )
    .bind(apartmentId)
    .all<{ night: string; source: string }>();
  return results;
}
