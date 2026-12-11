import { createRequestHandler } from "react-router";
import { expireStaleHolds } from "~/lib/availability";
import { syncAllFeeds } from "~/lib/ical/sync.server";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  async fetch(request) {
    return requestHandler(request);
  },

  // Every 5 minutes (see wrangler.jsonc): free dates held by unpaid
  // bookings, then import the Airbnb / Booking.com calendars.
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      (async () => {
        const expired = await expireStaleHolds(env.DB);
        if (expired > 0) console.log(`[cron] released ${expired} unpaid hold(s)`);
        await syncAllFeeds();
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
