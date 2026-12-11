import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { icalFeeds } from "~/db/schema";
import { getExportNights } from "~/lib/availability";
import { config, db } from "~/lib/config.server";
import { today } from "~/lib/dates";
import { generateIcal } from "~/lib/ical/generate";
import type { Route } from "./+types/ical";

// The calendar Airbnb / Booking.com import from us: /ical/<secret-token>.ics
export async function loader({ params }: Route.LoaderArgs) {
  const token = params.file.replace(/\.ics$/, "");
  const [feed] = token
    ? await db().select().from(icalFeeds).where(eq(icalFeeds.exportToken, token))
    : [];
  if (!feed) throw new Response("Not found", { status: 404 });

  const nights = await getExportNights(env.DB, feed, today());
  const body = generateIcal({
    nights,
    host: config.siteHost,
    calendarId: `apt${feed.apartmentId}`,
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      // Channels must always get the current state
      "Cache-Control": "no-store",
    },
  });
}
