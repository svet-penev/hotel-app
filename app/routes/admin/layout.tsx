import { count, isNull } from "drizzle-orm";
import { NavLink, Outlet } from "react-router";
import { syncConflicts } from "~/db/schema";
import { requireAdmin } from "~/lib/access.server";
import { db } from "~/lib/config.server";
import type { Route } from "./+types/layout";

// Runs before every loader and action under /admin.
export const middleware: Route.MiddlewareFunction[] = [
  async ({ request }) => {
    await requireAdmin(request);

    // Form posts must come from this site (defence against cross-site requests).
    if (request.method !== "GET" && request.method !== "HEAD") {
      const origin = request.headers.get("Origin");
      if (origin && new URL(origin).host !== new URL(request.url).host) {
        throw new Response("Forbidden", { status: 403 });
      }
    }
  },
];

export async function loader() {
  const [row] = await db()
    .select({ open: count() })
    .from(syncConflicts)
    .where(isNull(syncConflicts.resolvedAt));
  return { openConflicts: row?.open ?? 0 };
}

export function meta() {
  return [{ title: "Админ панел" }, { name: "robots", content: "noindex" }];
}

const NAV = [
  { to: "/admin", label: "Резервации", end: true },
  { to: "/admin/calendar", label: "Календар", end: false },
  { to: "/admin/apartments", label: "Апартаменти", end: false },
  { to: "/admin/settings", label: "Настройки", end: false },
];

export default function AdminLayout({ loaderData }: Route.ComponentProps) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <span className="font-bold text-brand-700">Админ панел</span>
          <nav className="flex flex-wrap gap-1 text-sm">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 font-medium ${
                    isActive ? "bg-brand-600 text-white" : "text-stone-700 hover:bg-stone-100"
                  }`
                }
              >
                {item.label}
                {item.to === "/admin" && loaderData.openConflicts > 0 && (
                  <span className="ml-2 rounded-full bg-red-600 px-1.5 text-xs text-white">
                    {loaderData.openConflicts}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
          <a href="/" className="ml-auto text-sm text-stone-500 underline">
            Към сайта
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
