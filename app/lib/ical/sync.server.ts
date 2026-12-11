import { env } from "cloudflare:workers";
import { asc, eq, ne, sql } from "drizzle-orm";
import { icalFeeds } from "~/db/schema";
import { applyFeedNights, type FeedConflict } from "../availability";
import { listApartments } from "../apartments.server";
import { config, db, getSettings, nowSec } from "../config.server";
import { addDays, today } from "../dates";
import { sendEmail } from "../email.server";
import { eventsToNights, parseIcal } from "./parse";

// Stay well under the Workers subrequest limit; the least recently synced
// feeds go first, so every feed gets its turn within a couple of runs.
const FEEDS_PER_RUN = 20;
const HORIZON_DAYS = 730;
const MAX_ICS_BYTES = 2_000_000;

export type Feed = typeof icalFeeds.$inferSelect;

/**
 * Download a channel's calendar and return the nights it occupies.
 * Throws on any doubt (HTTP error, not a calendar, too large): the caller
 * then keeps the previous blocks instead of freeing dates by mistake.
 */
export async function fetchFeedNights(feed: Pick<Feed, "importUrl">, todayDate: string) {
  const url = new URL(feed.importUrl);
  if (url.protocol !== "https:") throw new Error("Calendar URL must use https");

  const response = await fetch(url, {
    headers: { Accept: "text/calendar, text/plain;q=0.9, */*;q=0.1" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const text = await response.text();
  if (text.length > MAX_ICS_BYTES) throw new Error("Calendar file is too large");

  // Skip anything that originated from our own export, in case a channel
  // ever echoes imported events back.
  const events = parseIcal(text).filter((e) => !e.uid.endsWith(`@${config.siteHost}`));
  return eventsToNights(events, todayDate, addDays(todayDate, HORIZON_DAYS));
}

export async function syncFeed(feed: Feed): Promise<{ ok: boolean; newConflicts: FeedConflict[] }> {
  const todayDate = today();
  try {
    const nights = await fetchFeedNights(feed, todayDate);
    const { newConflicts } = await applyFeedNights(env.DB, feed, nights, todayDate);
    await db()
      .update(icalFeeds)
      .set({ lastAttemptAt: nowSec(), lastSuccessAt: nowSec(), lastError: null })
      .where(eq(icalFeeds.id, feed.id));
    return { ok: true, newConflicts };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[ical] feed ${feed.id} (${feed.channel}) failed: ${message}`);
    await db()
      .update(icalFeeds)
      .set({ lastAttemptAt: nowSec(), lastError: message.slice(0, 500) })
      .where(eq(icalFeeds.id, feed.id));
    return { ok: false, newConflicts: [] };
  }
}

/** Cron entry point: import the channel calendars and report new conflicts. */
export async function syncAllFeeds(): Promise<void> {
  const feeds = await db()
    .select()
    .from(icalFeeds)
    .where(ne(icalFeeds.importUrl, ""))
    .orderBy(asc(sql`coalesce(${icalFeeds.lastAttemptAt}, 0)`))
    .limit(FEEDS_PER_RUN);

  const found: { feed: Feed; conflicts: FeedConflict[] }[] = [];
  for (const feed of feeds) {
    const { newConflicts } = await syncFeed(feed);
    if (newConflicts.length > 0) found.push({ feed, conflicts: newConflicts });
  }
  if (found.length === 0) return;

  const { owner_email } = await getSettings();
  if (!owner_email) return;
  const names = new Map(
    (await listApartments("bg", { includeInactive: true })).map((a) => [a.id, a.name]),
  );
  await sendEmail({
    to: owner_email,
    subject: "ВНИМАНИЕ: двойна резервация между платформите",
    lines: [
      "При синхронизацията на календарите открихме дати, които са заети от два източника едновременно:",
      "",
      ...found.flatMap(({ feed, conflicts }) =>
        conflicts.map(
          (c) =>
            `${names.get(feed.apartmentId) ?? feed.apartmentId}: нощта на ${c.night} е заета от ${c.existingSource}, а ${feed.channel} също има резервация.`,
        ),
      ),
      "",
      "Свържете се с един от гостите и откажете едната резервация.",
      `${config.siteUrl}/admin`,
    ],
  });
}
