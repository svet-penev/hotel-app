import { desc, eq, inArray, isNull } from "drizzle-orm";
import { Form, Link } from "react-router";
import { BOOKING_STATUSES, bookings, icalFeeds, syncConflicts, type BookingStatus } from "~/db/schema";
import { SOURCE_LABELS, STATUS_LABELS, STATUS_STYLES } from "~/lib/admin";
import { listApartments } from "~/lib/apartments.server";
import { db, nowSec } from "~/lib/config.server";
import { formatDate, formatMoney } from "~/lib/i18n";
import type { Route } from "./+types/bookings";

export async function loader({ request }: Route.LoaderArgs) {
  const param = new URL(request.url).searchParams.get("status") ?? "active";
  const statuses: BookingStatus[] =
    param === "all"
      ? [...BOOKING_STATUSES]
      : (BOOKING_STATUSES as readonly string[]).includes(param)
        ? [param as BookingStatus]
        : ["confirmed", "pending"];

  const [rows, conflicts, apartments] = await Promise.all([
    db()
      .select()
      .from(bookings)
      .where(inArray(bookings.status, statuses))
      .orderBy(desc(bookings.checkIn))
      .limit(300),
    db()
      .select({
        id: syncConflicts.id,
        apartmentId: syncConflicts.apartmentId,
        night: syncConflicts.night,
        existingSource: syncConflicts.existingSource,
        existingBookingId: syncConflicts.existingBookingId,
        channel: icalFeeds.channel,
      })
      .from(syncConflicts)
      .innerJoin(icalFeeds, eq(icalFeeds.id, syncConflicts.feedId))
      .where(isNull(syncConflicts.resolvedAt))
      .orderBy(syncConflicts.night),
    listApartments("bg", { includeInactive: true }),
  ]);
  const names = Object.fromEntries(apartments.map((a) => [a.id, a.name]));

  return {
    filter: param,
    conflicts: conflicts.map((c) => ({ ...c, apartment: names[c.apartmentId] ?? "" })),
    bookings: rows.map((b) => ({
      id: b.id,
      apartment: names[b.apartmentId] ?? "",
      checkIn: b.checkIn,
      checkOut: b.checkOut,
      status: b.status,
      guestName: b.guestName,
      guests: b.guests,
      totalCents: b.totalCents,
      refundedCents: b.refundedCents,
    })),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  if (form.get("intent") === "resolve-conflict") {
    await db()
      .update(syncConflicts)
      .set({ resolvedAt: nowSec() })
      .where(eq(syncConflicts.id, Number(form.get("id"))));
  }
  return null;
}

const FILTERS = [
  { value: "active", label: "Активни" },
  { value: "confirmed", label: "Потвърдени" },
  { value: "pending", label: "Очакват плащане" },
  { value: "cancelled", label: "Отказани" },
  { value: "expired", label: "Незавършени" },
  { value: "all", label: "Всички" },
];

export default function AdminBookings({ loaderData }: Route.ComponentProps) {
  const { conflicts, filter } = loaderData;
  return (
    <div className="space-y-6">
      {conflicts.length > 0 && (
        <section className="rounded-2xl border border-red-300 bg-red-50 p-5">
          <h2 className="text-lg font-bold text-red-900">Двойни резервации ({conflicts.length})</h2>
          <p className="mb-3 text-sm text-red-800">
            Тези нощи са заети от два източника едновременно. Свържете се с гостите и откажете
            едната резервация. Конфликтът изчезва сам, когато едната страна освободи датата.
          </p>
          <table className="table">
            <thead>
              <tr><th>Апартамент</th><th>Нощ</th><th>Заета от</th><th>Дублира се от</th><th /></tr>
            </thead>
            <tbody>
              {conflicts.map((c) => (
                <tr key={c.id}>
                  <td>{c.apartment}</td>
                  <td>{formatDate(c.night, "bg")}</td>
                  <td>
                    {c.existingBookingId ? (
                      <Link className="underline" to={`/admin/bookings/${c.existingBookingId}`}>
                        {SOURCE_LABELS[c.existingSource]}
                      </Link>
                    ) : (
                      SOURCE_LABELS[c.existingSource]
                    )}
                  </td>
                  <td>{SOURCE_LABELS[c.channel]}</td>
                  <td className="text-right">
                    <Form method="post">
                      <input type="hidden" name="intent" value="resolve-conflict" />
                      <input type="hidden" name="id" value={c.id} />
                      <button className="text-sm underline" type="submit">Маркирай като решен</button>
                    </Form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold">Резервации от сайта</h1>
          <div className="flex flex-wrap gap-1 text-sm">
            {FILTERS.map((f) => (
              <Link
                key={f.value}
                to={`?status=${f.value}`}
                className={`rounded-md px-2.5 py-1 ${filter === f.value ? "bg-stone-800 text-white" : "bg-stone-100 hover:bg-stone-200"}`}
              >
                {f.label}
              </Link>
            ))}
          </div>
        </div>

        {loaderData.bookings.length === 0 ? (
          <p className="text-sm text-stone-500">Няма резервации.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Настаняване</th><th>Напускане</th><th>Апартамент</th><th>Гост</th><th>Сума</th><th>Статус</th></tr>
              </thead>
              <tbody>
                {loaderData.bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-stone-50">
                    <td><Link className="font-medium underline" to={`/admin/bookings/${b.id}`}>{formatDate(b.checkIn, "bg")}</Link></td>
                    <td>{formatDate(b.checkOut, "bg")}</td>
                    <td>{b.apartment}</td>
                    <td>{b.guestName} ({b.guests})</td>
                    <td>
                      {formatMoney(b.totalCents, "bg")}
                      {b.refundedCents > 0 && (
                        <span className="block text-xs text-stone-500">върнати {formatMoney(b.refundedCents, "bg")}</span>
                      )}
                    </td>
                    <td>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLES[b.status]}`}>
                        {STATUS_LABELS[b.status]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
