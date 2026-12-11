import { diffDays, isValidDate, isWeekendNight, nightsBetween } from "./dates";

export const MAX_STAY_NIGHTS = 90;

export interface PricingApartment {
  maxGuests: number;
  basePriceCents: number;
  cleaningFeeCents: number;
  minNights: number;
}

export interface PricingSeason {
  startDate: string;
  /** Inclusive */
  endDate: string;
  weekdayPriceCents: number;
  weekendPriceCents: number;
  minNights: number | null;
}

export interface PricingDiscount {
  minNights: number;
  percent: number;
}

export interface QuoteInput {
  apartment: PricingApartment;
  seasons: PricingSeason[];
  discounts: PricingDiscount[];
  checkIn: string;
  checkOut: string;
  guests: number;
}

export interface Quote {
  ok: true;
  nights: { date: string; priceCents: number }[];
  subtotalCents: number;
  discountPercent: number;
  discountCents: number;
  cleaningFeeCents: number;
  totalCents: number;
}

export type QuoteError =
  | { ok: false; error: "invalid_dates" }
  | { ok: false; error: "too_long"; maxNights: number }
  | { ok: false; error: "min_nights"; minNights: number }
  | { ok: false; error: "too_many_guests"; maxGuests: number };

/** The season covering a night; when seasons overlap the latest-starting wins. */
function seasonFor(
  night: string,
  seasons: PricingSeason[],
): PricingSeason | undefined {
  let match: PricingSeason | undefined;
  for (const season of seasons) {
    if (night < season.startDate || night > season.endDate) continue;
    if (!match || season.startDate > match.startDate) match = season;
  }
  return match;
}

export function quote(input: QuoteInput): Quote | QuoteError {
  const { apartment, seasons, discounts, checkIn, checkOut, guests } = input;

  if (!isValidDate(checkIn) || !isValidDate(checkOut)) {
    return { ok: false, error: "invalid_dates" };
  }
  const count = diffDays(checkIn, checkOut);
  if (count < 1) return { ok: false, error: "invalid_dates" };
  if (count > MAX_STAY_NIGHTS) {
    return { ok: false, error: "too_long", maxNights: MAX_STAY_NIGHTS };
  }
  if (!Number.isInteger(guests) || guests < 1) {
    return { ok: false, error: "too_many_guests", maxGuests: apartment.maxGuests };
  }
  if (guests > apartment.maxGuests) {
    return { ok: false, error: "too_many_guests", maxGuests: apartment.maxGuests };
  }

  // Minimum stay is set by the season of the arrival night, if it has one.
  const minNights =
    seasonFor(checkIn, seasons)?.minNights ?? apartment.minNights;
  if (count < minNights) return { ok: false, error: "min_nights", minNights };

  const nights = nightsBetween(checkIn, checkOut).map((date) => {
    const season = seasonFor(date, seasons);
    const priceCents = season
      ? isWeekendNight(date)
        ? season.weekendPriceCents
        : season.weekdayPriceCents
      : apartment.basePriceCents;
    return { date, priceCents };
  });

  const subtotalCents = nights.reduce((sum, n) => sum + n.priceCents, 0);
  const discountPercent = discounts
    .filter((d) => count >= d.minNights)
    .reduce((best, d) => Math.max(best, d.percent), 0);
  const discountCents = Math.round((subtotalCents * discountPercent) / 100);

  return {
    ok: true,
    nights,
    subtotalCents,
    discountPercent,
    discountCents,
    cleaningFeeCents: apartment.cleaningFeeCents,
    totalCents: subtotalCents - discountCents + apartment.cleaningFeeCents,
  };
}
