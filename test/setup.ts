import { applyD1Migrations, env } from "cloudflare:test";
import { beforeEach } from "vitest";

const TABLES = [
  "sync_conflicts",
  "occupied_nights",
  "ical_feeds",
  "manual_blocks",
  "bookings",
  "long_stay_discounts",
  "seasons",
  "photos",
  "apartment_translations",
  "apartments",
  "settings",
];

// Every test starts from an empty, fully migrated database.
beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  await env.DB.batch(TABLES.map((table) => env.DB.prepare(`DELETE FROM ${table}`)));
});
