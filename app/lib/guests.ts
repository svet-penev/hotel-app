/** The most guests any booking or search may have: both apartments sleep two. */
export const MAX_GUESTS = 2;

/** A guest count from a URL or form, kept between 1 and `limit`. */
export function clampGuests(raw: unknown, limit: number = MAX_GUESTS, fallback = 2): number {
  const n = Math.floor(Number(raw));
  const value = Number.isFinite(n) && n >= 1 ? n : fallback;
  return Math.min(Math.max(1, Math.min(limit, MAX_GUESTS)), Math.max(1, value));
}
