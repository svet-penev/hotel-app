import { useEffect, useId, useRef, useState } from "react";
import { addDays, dayOfWeek, nightsBetween } from "~/lib/dates";
import { formatDate, monthLabel, translator, weekdayLabels, type Locale } from "~/lib/i18n";
import { Icon } from "./Icon";

interface Props {
  locale: Locale;
  id: string;
  name: string;
  label: string;
  value: string;
  /** Earliest selectable day */
  min: string;
  required?: boolean;
  onChange?: (value: string) => void;
  /** Which edge the picker lines up with, so it stays on screen */
  align?: "left" | "right";
}

/**
 * A date field that speaks the page's language. The browser's own date input
 * shows its format and words in the browser's language (e.g. "mm/dd/yyyy"),
 * whatever the page language. Before the page is interactive (and without
 * JavaScript) the native input is rendered, so the form always works.
 */
export function DateField({ locale, id, name, label, value, min, required, onChange, align = "left" }: Props) {
  const t = translator(locale);
  const [hydrated, setHydrated] = useState(false);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState((value || min).slice(0, 7));
  const root = useRef<HTMLDivElement>(null);
  const popupId = useId();

  useEffect(() => setHydrated(true), []);

  // Show the month of the chosen date whenever the picker opens
  useEffect(() => {
    if (open) setMonth((value && value >= min ? value : min).slice(0, 7));
  }, [open, value, min]);

  // Close on a click outside or Escape
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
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
      <div>
        <label className="label px-1" htmlFor={id}>{label}</label>
        <input
          className="input"
          type="date"
          id={id}
          name={name}
          min={min}
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
          required={required}
        />
      </div>
    );
  }

  const start = `${month}-01`;
  const next = shiftMonth(month, 1);
  const days = nightsBetween(start, `${next}-01`);
  const offset = (dayOfWeek(start) + 6) % 7; // Monday first
  const canGoBack = month > min.slice(0, 7);

  const pick = (day: string) => {
    onChange?.(day);
    setOpen(false);
  };

  return (
    <div ref={root} className="relative">
      <label className="label px-1" htmlFor={id}>{label}</label>
      <input type="hidden" name={name} value={value} />
      <button
        type="button"
        id={id}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={popupId}
        onClick={() => setOpen((v) => !v)}
        className="input flex items-center justify-between gap-2 text-left"
      >
        <span className={value ? "truncate text-ink" : "truncate text-ink/50"}>
          {value ? formatDate(value, locale) : t("search.pickDate")}
        </span>
        <Icon name="calendar" className="h-4.5 w-4.5 shrink-0 text-brand-600" />
      </button>

      {open && (
        <div
          id={popupId}
          role="dialog"
          aria-label={label}
          className={`absolute top-full z-50 mt-2 w-[19rem] max-w-[calc(100vw-2.5rem)] rounded-2xl border border-ink/15 bg-paper p-4 shadow-lift ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setMonth(shiftMonth(month, -1))}
              disabled={!canGoBack}
              aria-label={t("calendar.prev")}
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink/70 transition hover:bg-sand disabled:opacity-30"
            >
              <Icon name="arrowLeft" className="h-4 w-4" />
            </button>
            <p className="heading text-base first-letter:uppercase">{monthLabel(month, locale)}</p>
            <button
              type="button"
              onClick={() => setMonth(next)}
              aria-label={t("calendar.next")}
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink/70 transition hover:bg-sand"
            >
              <Icon name="arrowRight" className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-y-1 text-center text-sm">
            {weekdayLabels(locale).map((name) => (
              <div key={name} className="pb-1 font-sans text-[11px] font-semibold uppercase tracking-wide text-teal">{name}</div>
            ))}
            {Array.from({ length: offset }, (_, i) => <div key={`pad-${i}`} />)}
            {days.map((day) => {
              const disabled = day < min;
              const selected = day === value;
              // The first day that can be picked gets a gold ring
              const isFirst = day === min;
              return (
                <button
                  key={day}
                  type="button"
                  disabled={disabled}
                  onClick={() => pick(day)}
                  aria-label={formatDate(day, locale)}
                  aria-pressed={selected}
                  className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full font-sans transition ${
                    selected
                      ? "bg-brand-600 font-semibold text-paper shadow-soft"
                      : disabled
                        ? "cursor-not-allowed text-ink/35 line-through decoration-ink/20"
                        : `font-medium text-ink hover:bg-mustard-soft ${isFirst ? "ring-1 ring-mustard" : ""}`
                  }`}
                >
                  {Number(day.slice(8))}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** "2026-12" shifted by n months */
function shiftMonth(yearMonth: string, n: number): string {
  const [year, month] = yearMonth.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + n, 1)).toISOString().slice(0, 7);
}

interface RangeProps {
  locale: Locale;
  today: string;
  checkIn: string;
  checkOut: string;
  labels: { checkIn: string; checkOut: string };
}

/** Arrival and departure fields that keep departure after arrival. */
export function DateRangeFields({ locale, today, labels, ...initial }: RangeProps) {
  const [checkIn, setCheckIn] = useState(initial.checkIn);
  const [checkOut, setCheckOut] = useState(initial.checkOut);

  // Follow new values from the server (e.g. after picking in the big calendar)
  useEffect(() => setCheckIn(initial.checkIn), [initial.checkIn]);
  useEffect(() => setCheckOut(initial.checkOut), [initial.checkOut]);

  return (
    <>
      <DateField
        locale={locale}
        id="checkIn"
        name="checkIn"
        label={labels.checkIn}
        value={checkIn}
        min={today}
        required
        onChange={(day) => {
          setCheckIn(day);
          if (checkOut && checkOut <= day) setCheckOut("");
        }}
      />
      <DateField
        locale={locale}
        id="checkOut"
        name="checkOut"
        label={labels.checkOut}
        value={checkOut}
        min={addDays(checkIn || today, 1)}
        required
        onChange={setCheckOut}
        align="right"
      />
    </>
  );
}
