import { env } from "cloudflare:workers";
import { Link } from "react-router";
import { SOURCE_LABELS } from "~/lib/admin";
import { listApartments } from "~/lib/apartments.server";
import { addDays, dayOfWeek, isValidDate, nightsBetween, today } from "~/lib/dates";
import type { Route } from "./+types/calendar";

const DAYS = 42;

export async function loader({ request }: Route.LoaderArgs) {
  const param = new URL(request.url).searchParams.get("from");
  const todayDate = today();
  const from = isValidDate(param) ? param : todayDate;
  const to = addDays(from, DAYS);

  const [apartments, nights] = await Promise.all([
    listApartments("bg", { includeInactive: true }),
    env.DB.prepare(
      `SELECT o.apartment_id AS apartmentId, o.night, o.source,
              o.booking_id AS bookingId, b.status, b.guest_name AS guestName
         FROM occupied_nights o
         LEFT JOIN bookings b ON b.id = o.booking_id
        WHERE o.night >= ? AND o.night < ?`,
    )
      .bind(from, to)
      .all<{
        apartmentId: number;
        night: string;
        source: string;
        bookingId: string | null;
        status: string | null;
        guestName: string | null;
      }>(),
  ]);

  return {
    today: todayDate,
    from,
    days: nightsBetween(from, to),
    apartments: apartments.map((a) => ({ id: a.id, name: a.name })),
    nights: nights.results,
  };
}

const COLORS: Record<string, string> = {
  direct: "bg-emerald-500",
  pending: "bg-amber-400",
  manual: "bg-stone-500",
  airbnb: "bg-rose-500",
  booking: "bg-blue-600",
};

export default function AdminCalendar({ loaderData }: Route.ComponentProps) {
  const { days, apartments, from } = loaderData;
  const byCell = new Map(loaderData.nights.map((n) => [`${n.apartmentId}:${n.night}`, n]));

  return (
    <div className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Календар на заетостта</h1>
        <div className="flex gap-2 text-sm">
          <Link className="btn-secondary" to={`?from=${addDays(from, -28)}`}>← 4 седмици</Link>
          <Link className="btn-secondary" to={`?from=${loaderData.today}`}>Днес</Link>
          <Link className="btn-secondary" to={`?from=${addDays(from, 28)}`}>4 седмици →</Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-4 text-xs">
        <span className="flex items-center gap-1.5"><i className={`h-3 w-3 rounded-sm ${COLORS.direct}`} />Сайт (платена)</span>
        <span className="flex items-center gap-1.5"><i className={`h-3 w-3 rounded-sm ${COLORS.pending}`} />Сайт (очаква плащане)</span>
        <span className="flex items-center gap-1.5"><i className={`h-3 w-3 rounded-sm ${COLORS.airbnb}`} />Airbnb</span>
        <span className="flex items-center gap-1.5"><i className={`h-3 w-3 rounded-sm ${COLORS.booking}`} />Booking.com</span>
        <span className="flex items-center gap-1.5"><i className={`h-3 w-3 rounded-sm ${COLORS.manual}`} />Ръчна блокировка</span>
      </div>

      <div className="overflow-x-auto">
        <table className="border-separate border-spacing-0.5 text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 bg-white pr-3 text-left">Апартамент</th>
              {days.map((day) => (
                <th
                  key={day}
                  className={`w-7 min-w-7 font-normal ${[0, 6].includes(dayOfWeek(day)) ? "text-brand-700" : "text-stone-500"} ${day === loaderData.today ? "font-bold underline" : ""}`}
                  title={day}
                >
                  {Number(day.slice(8))}
                  <div className="text-[10px]">{day.slice(5, 7)}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {apartments.map((apartment) => (
              <tr key={apartment.id}>
                <td className="sticky left-0 whitespace-nowrap bg-white pr-3 font-medium">
                  <Link className="underline" to={`/admin/apartments/${apartment.id}`}>{apartment.name}</Link>
                </td>
                {days.map((day) => {
                  const cell = byCell.get(`${apartment.id}:${day}`);
                  if (!cell) return <td key={day} className="h-7 rounded-sm bg-stone-100" />;
                  const color = cell.status === "pending" ? COLORS.pending : COLORS[cell.source];
                  const title = `${day} · ${SOURCE_LABELS[cell.source]}${cell.guestName ? ` · ${cell.guestName}` : ""}`;
                  return (
                    <td key={day} className={`h-7 rounded-sm ${color}`} title={title}>
                      {cell.bookingId && (
                        <Link to={`/admin/bookings/${cell.bookingId}`} className="block h-7" aria-label={title} />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
