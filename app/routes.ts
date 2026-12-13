import {
  type RouteConfig,
  index,
  layout,
  prefix,
  route,
} from "@react-router/dev/routes";

// The public site exists once per language: English at "/", the others under
// "/bg" and "/ro". The same route modules serve all three; the language is
// read from the URL.
const site = (locale: string) =>
  layout("routes/site/layout.tsx", { id: `site-${locale}` }, [
    index("routes/site/home.tsx", { id: `home-${locale}` }),
    route("apartments/:slug", "routes/site/apartment.tsx", { id: `apartment-${locale}` }),
    route("booking/:token", "routes/site/booking.tsx", { id: `booking-${locale}` }),
    route("terms", "routes/site/terms.tsx", { id: `terms-${locale}` }),
  ]);

export default [
  site("en"),
  ...prefix("bg", [site("bg")]),
  ...prefix("ro", [site("ro")]),

  route("photos/*", "routes/photos.ts"),
  route("ical/:file", "routes/ical.ts"),
  route("webhooks/stripe", "routes/stripe-webhook.ts"),

  route("admin", "routes/admin/layout.tsx", [
    index("routes/admin/bookings.tsx"),
    route("bookings/:id", "routes/admin/booking.tsx"),
    route("bookings/:id/invoice", "routes/admin/invoice.tsx"),
    route("calendar", "routes/admin/calendar.tsx"),
    route("apartments", "routes/admin/apartments.tsx"),
    route("apartments/:id", "routes/admin/apartment.tsx"),
    route("settings", "routes/admin/settings.tsx"),
  ]),
] satisfies RouteConfig;
