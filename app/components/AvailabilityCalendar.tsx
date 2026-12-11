import { Link } from "react-router";
import { addDays, dayOfWeek, nightsBetween } from "~/lib/dates";
import { monthLabel, weekdayLabels, type Locale } from "~/lib/i18n";

interface Props {
  locale: Locale;
  /** First selectable day */
  today: string;
  months: number;
  occupied: string[];
  checkIn: string;
  checkOut: string;
  /** Builds the link that selects the given dates */
  hrefFor: (checkIn: string, checkOut: string) => string;
}

/**
 * Month grids showing free and taken nights. Days are plain links, so
 * picking dates works without JavaScript: the first click sets the arrival
 * day, the second the departure day.
 */
export function AvailabilityCalendar(props: Props) {
  const { locale, today, months, checkIn, checkOut, hrefFor } = props;
  const occupied = new Set(props.occupied);
  const weekdays = weekdayLabels(locale);
  const choosingCheckOut = checkIn !== "" && checkOut === "";

  // When choosing a departure day: the first taken night after arrival is
  // the latest possible departure (you can leave on the day someone arrives).
  let lastCheckOut = "";
  if (choosingCheckOut) {
    let day = checkIn;
    for (let i = 0; i < 366 && !occupied.has(day); i++) day = addDays(day, 1);
    lastCheckOut = day;
  }

  const firstMonth = today.slice(0, 7);
  const monthStarts = Array.from({ length: months }, (_, i) => {
    const [year, month] = firstMonth.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1 + i, 1));
    return date.toISOString().slice(0, 10);
  });

  return (
    <div className="grid gap-6 sm:grid-cols-2">
      {monthStarts.map((start) => {
        const next = new Date(`${start}T00:00:00Z`);
        next.setUTCMonth(next.getUTCMonth() + 1);
        const days = nightsBetween(start, next.toISOString().slice(0, 10));
        // Monday-first offset of the 1st
        const offset = (dayOfWeek(start) + 6) % 7;

        return (
          <div key={start}>
            <h3 className="mb-2 text-sm font-semibold first-letter:uppercase">{monthLabel(start.slice(0, 7), locale)}</h3>
            <div className="grid grid-cols-7 gap-1 text-center text-xs">
              {weekdays.map((name) => (
                <div key={name} className="py-1 font-medium text-stone-400">{name}</div>
              ))}
              {Array.from({ length: offset }, (_, i) => <div key={`pad-${i}`} />)}
              {days.map((day) => {
                const label = Number(day.slice(8));
                const past = day < today;
                const taken = occupied.has(day);
                const inStay =
                  checkIn !== "" &&
                  ((checkOut !== "" && day >= checkIn && day < checkOut) || day === checkIn);
                const isCheckOutDay = checkOut !== "" && day === checkOut;

                let href: string | null = null;
                if (choosingCheckOut && day > checkIn && day <= lastCheckOut) {
                  href = hrefFor(checkIn, day);
                } else if (!past && !taken) {
                  href = hrefFor(day, "");
                }

                const base = "flex h-9 items-center justify-center rounded-md";
                if (inStay || isCheckOutDay) {
                  return (
                    <Link
                      key={day}
                      to={hrefFor(day, "")}
                      preventScrollReset
                      className={`${base} ${isCheckOutDay ? "bg-brand-100 text-brand-700" : "bg-brand-600 text-white"} font-semibold`}
                    >
                      {label}
                    </Link>
                  );
                }
                if (!href) {
                  return (
                    <div
                      key={day}
                      className={`${base} ${
                        past
                          ? "text-stone-300"
                          : taken
                            ? "bg-stone-200 text-stone-400 line-through"
                            : "text-stone-300"
                      }`}
                    >
                      {label}
                    </div>
                  );
                }
                return (
                  <Link
                    key={day}
                    to={href}
                    preventScrollReset
                    className={`${base} ${
                      taken ? "bg-stone-200 text-stone-500" : "bg-emerald-50 text-stone-800"
                    } hover:bg-brand-100`}
                  >
                    {label}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
