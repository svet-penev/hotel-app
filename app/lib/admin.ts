// Small helpers shared by the admin screens (Bulgarian UI).

export const SOURCE_LABELS: Record<string, string> = {
  direct: "Сайт",
  manual: "Ръчна блокировка",
  airbnb: "Airbnb",
  booking: "Booking.com",
};

export const STATUS_LABELS: Record<string, string> = {
  pending: "Очаква плащане",
  confirmed: "Потвърдена",
  cancelled: "Отказана",
  expired: "Незавършена",
};

export const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-100 text-amber-900",
  confirmed: "bg-emerald-100 text-emerald-900",
  cancelled: "bg-stone-200 text-stone-700",
  expired: "bg-stone-200 text-stone-500",
};

/** "120", "120.50" or "120,50" euros -> cents; null when not a valid amount. */
export function parseEuros(value: FormDataEntryValue | null): number | null {
  const text = String(value ?? "").trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  return Math.round(Number(text) * 100);
}

export const eurosInput = (cents: number) =>
  cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);

export function parseInteger(value: FormDataEntryValue | null, min: number, max: number): number | null {
  const number = Number(String(value ?? "").trim());
  return Number.isInteger(number) && number >= min && number <= max ? number : null;
}

export function formatTimestamp(seconds: number | null): string {
  if (!seconds) return "никога";
  return new Intl.DateTimeFormat("bg-BG", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Sofia",
  }).format(new Date(seconds * 1000));
}
