import { useEffect, useId, useRef, useState } from "react";
import { addDays, dayOfWeek, nightsBetween } from "~/lib/dates";
import { formatDate, formatDateShort, monthLabel, translator, weekdayLabels, type Locale } from "~/lib/i18n";
import { Icon } from "./Icon";

interface RangeProps {
  locale: Locale;
  /** Earliest day that can be picked */
  today: string;
  checkIn: string;
  checkOut: string;
  labels: { checkIn: string; checkOut: string };
}

type Step = "in" | "out";

/**
 * Arrival and departure fields that open one wide drop-down calendar under
 * them. The first click picks the arrival, the second the departure, with
 * the stay highlighted in between. The panel spans the whole form, so the
 * form must be `relative`.
 *
 * Before the page is interactive (and without JavaScript) the browser's own
 * date inputs are rendered, so the form always works.
 */
export function DateRangeFields({ locale, today, labels, ...initial }: RangeProps) {
  const t = translator(locale);
  const [hydrated, setHydrated] = useState(false);
  const [checkIn, setCheckIn] = useState(initial.checkIn);
  const [checkOut, setCheckOut] = useState(initial.checkOut);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("in");
  const [month, setMonth] = useState((initial.checkIn || today).slice(0, 7));
  const [hover, setHover] = useState("");
  const panelId = useId();
  const fields = useRef<HTMLDivElement[]>([]);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => setHydrated(true), []);

  // Follow new values from the server (e.g. after picking in the big calendar)
  useEffect(() => setCheckIn(initial.checkIn), [initial.checkIn]);
  useEffect(() => setCheckOut(initial.checkOut), [initial.checkOut]);

  // Close on a click outside the fields and the panel, or on Escape
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      const inside = panel.current?.contains(target) || fields.current.some((el) => el?.contains(target));
      if (!inside) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!hydrated) {
    return (
      <>
        {(["checkIn", "checkOut"] as const).map((name) => (
          <div key={name}>
            <label className="label px-1" htmlFor={name}>{labels[name]}</label>
            <input
              className="input"
              type="date"
              id={name}
              name={name}
              min={name === "checkIn" ? today : addDays(today, 1)}
              defaultValue={name === "checkIn" ? checkIn : checkOut}
              required
            />
          </div>
        ))}
      </>
    );
  }

  const openAt = (which: Step) => {
    const nextStep = which === "out" && !checkIn ? "in" : which;
    setStep(nextStep);
    const focus = nextStep === "out" ? checkOut || checkIn : checkIn;
    setMonth((focus && focus >= today ? focus : today).slice(0, 7));
    setOpen(true);
  };

  const pick = (day: string) => {
    if (step === "in" || !checkIn || day <= checkIn) {
      setCheckIn(day);
      if (checkOut && checkOut <= day) setCheckOut("");
      setStep("out");
      return;
    }
    setCheckOut(day);
    setOpen(false);
  };

  const clear = () => {
    setCheckIn("");
    setCheckOut("");
    setStep("in");
  };

  // The stay to highlight: the chosen one, or the one the pointer is previewing
  const rangeEnd = checkOut || (step === "out" && hover > checkIn ? hover : "");
  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut).length : 0;
  const canGoBack = month > today.slice(0, 7);

  const field = (which: Step, index: number) => {
    const name = which === "in" ? "checkIn" : "checkOut";
    const value = which === "in" ? checkIn : checkOut;
    const active = open && step === which;
    return (
      <div
        className="relative"
        ref={(el) => {
          if (el) fields.current[index] = el;
        }}
      >
        <label className="label px-1" htmlFor={name}>{labels[name]}</label>
        <input type="hidden" name={name} value={value} />
        <button
          type="button"
          id={name}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => (active ? setOpen(false) : openAt(which))}
          className={`input flex items-center justify-between gap-2 text-left ${active ? "is-active" : ""}`}
        >
          <span className={value ? "truncate text-ink" : "truncate text-ink/50"}>
            {value ? formatDateShort(value, locale) : t("search.pickDate")}
          </span>
          <Icon
            name="calendar"
            className={`h-4.5 w-4.5 shrink-0 transition ${active ? "text-brand-700" : "text-brand-600"}`}
          />
        </button>

        {/* A small calendar right under the field that was clicked */}
        {active && (
          <div
            ref={panel}
            id={panelId}
            role="dialog"
            aria-label={t("calendar.title")}
            className={`date-panel absolute top-full z-50 mt-2 w-[17.5rem] max-w-[calc(100vw-2rem)] p-3 text-left ${
              which === "out" ? "right-0" : "left-0"
            }`}
          >
            <p className="mb-1 text-center font-print text-[11px] uppercase tracking-[0.14em] text-brand-700">
              {step === "in" ? t("calendar.pickIn") : t("calendar.pickOut")}
            </p>
            <div className="mb-1 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setMonth(shiftMonth(month, -1))}
                disabled={!canGoBack}
                aria-label={t("calendar.prev")}
                className="flex h-8 w-8 items-center justify-center rounded-full text-ink/70 transition hover:bg-sand disabled:opacity-30"
              >
                <Icon name="arrowLeft" className="h-4 w-4" />
              </button>
              <p className="heading text-[15px] first-letter:uppercase">{monthLabel(month, locale)}</p>
              <button
                type="button"
                onClick={() => setMonth(shiftMonth(month, 1))}
                aria-label={t("calendar.next")}
                className="flex h-8 w-8 items-center justify-center rounded-full text-ink/70 transition hover:bg-sand"
              >
                <Icon name="arrowRight" className="h-4 w-4" />
              </button>
            </div>
            <MonthGrid
              locale={locale}
              month={month}
              min={today}
              checkIn={checkIn}
              rangeEnd={rangeEnd}
              onPick={pick}
              onHover={setHover}
            />
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-ink/15 pt-2">
              <p className="font-print text-[13px] text-ink/70">
                {nights > 0 ? t("quote.nights", { nights }) : ""}
              </p>
              <button type="button" onClick={clear} className="font-print text-[13px] text-brand-700 underline-offset-2 hover:underline">
                {t("calendar.clear")}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {field("in", 0)}
      {field("out", 1)}
    </>
  );
}

function MonthGrid({
  locale,
  month,
  min,
  checkIn,
  rangeEnd,
  onPick,
  onHover,
}: {
  locale: Locale;
  month: string;
  min: string;
  checkIn: string;
  rangeEnd: string;
  onPick: (day: string) => void;
  onHover: (day: string) => void;
}) {
  const start = `${month}-01`;
  const days = nightsBetween(start, `${shiftMonth(month, 1)}-01`);
  const offset = (dayOfWeek(start) + 6) % 7; // Monday first

  return (
    <div>
      <div className="grid grid-cols-7 text-center" onPointerLeave={() => onHover("")}>
        {weekdayLabels(locale).map((name) => (
          <div key={name} className="pb-1 font-print text-[11px] uppercase text-teal">{name}</div>
        ))}
        {Array.from({ length: offset }, (_, i) => <div key={`pad-${i}`} />)}
        {days.map((day) => {
          const past = day < min;
          const isStart = day === checkIn;
          const isEnd = day === rangeEnd;
          const inside = checkIn && rangeEnd && day > checkIn && day < rangeEnd;
          return (
            <div
              key={day}
              className={`py-px ${inside ? "bg-mustard-soft" : ""} ${
                isStart && rangeEnd ? "rounded-l-full bg-mustard-soft" : ""
              } ${isEnd && checkIn ? "rounded-r-full bg-mustard-soft" : ""}`}
            >
              <button
                type="button"
                disabled={past}
                onClick={() => onPick(day)}
                onPointerEnter={() => onHover(day)}
                aria-label={formatDate(day, locale)}
                aria-pressed={isStart || isEnd}
                className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full font-sans text-[13px] transition ${
                  isStart || isEnd
                    ? "bg-brand-600 font-semibold text-paper shadow-soft"
                    : past
                      ? "cursor-not-allowed text-ink/30 line-through decoration-ink/20"
                      : `font-medium text-ink hover:bg-brand-100 ${day === min ? "ring-1 ring-mustard" : ""}`
                }`}
              >
                {Number(day.slice(8))}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** "2026-12" shifted by n months */
function shiftMonth(yearMonth: string, n: number): string {
  const [year, month] = yearMonth.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + n, 1)).toISOString().slice(0, 7);
}
