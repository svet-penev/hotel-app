import { asc, eq, inArray } from "drizzle-orm";
import {
  apartments,
  apartmentTranslations,
  longStayDiscounts,
  photos,
  seasons,
  type Locale,
} from "~/db/schema";
import { db } from "./config.server";
import { DEFAULT_LOCALE } from "./i18n";

export interface ApartmentSummary {
  id: number;
  slug: string;
  active: boolean;
  maxGuests: number;
  basePriceCents: number;
  cleaningFeeCents: number;
  minNights: number;
  name: string;
  description: string;
  amenities: string[];
  photoKeys: string[];
}

type Translation = typeof apartmentTranslations.$inferSelect;

/** The requested language, falling back to English, then to whatever exists. */
function pickTranslation(rows: Translation[], locale: Locale): Translation | undefined {
  const filled = rows.filter((row) => row.name.trim() !== "");
  return (
    filled.find((row) => row.locale === locale) ??
    filled.find((row) => row.locale === DEFAULT_LOCALE) ??
    filled[0]
  );
}

export async function listApartments(
  locale: Locale,
  options: { includeInactive?: boolean } = {},
): Promise<ApartmentSummary[]> {
  const rows = await db().select().from(apartments).orderBy(asc(apartments.id));
  const visible = options.includeInactive ? rows : rows.filter((row) => row.active);
  if (visible.length === 0) return [];

  const ids = visible.map((row) => row.id);
  const [translations, photoRows] = await Promise.all([
    db().select().from(apartmentTranslations).where(inArray(apartmentTranslations.apartmentId, ids)),
    db()
      .select()
      .from(photos)
      .where(inArray(photos.apartmentId, ids))
      .orderBy(asc(photos.sortOrder), asc(photos.id)),
  ]);

  return visible.map((row) => {
    const translation = pickTranslation(
      translations.filter((t) => t.apartmentId === row.id),
      locale,
    );
    return {
      id: row.id,
      slug: row.slug,
      active: row.active,
      maxGuests: row.maxGuests,
      basePriceCents: row.basePriceCents,
      cleaningFeeCents: row.cleaningFeeCents,
      minNights: row.minNights,
      name: translation?.name ?? row.slug,
      description: translation?.description ?? "",
      amenities: (translation?.amenities ?? "")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      photoKeys: photoRows.filter((p) => p.apartmentId === row.id).map((p) => p.r2Key),
    };
  });
}

export async function getApartmentBySlug(
  slug: string,
  locale: Locale,
): Promise<ApartmentSummary | undefined> {
  const all = await listApartments(locale, { includeInactive: true });
  return all.find((apartment) => apartment.slug === slug);
}

/** Seasons and discounts for the pricing calculation. */
export async function getPricingRules(apartmentId: number) {
  const [seasonRows, discountRows] = await Promise.all([
    db()
      .select()
      .from(seasons)
      .where(eq(seasons.apartmentId, apartmentId))
      .orderBy(asc(seasons.startDate)),
    db()
      .select()
      .from(longStayDiscounts)
      .where(eq(longStayDiscounts.apartmentId, apartmentId))
      .orderBy(asc(longStayDiscounts.minNights)),
  ]);
  return { seasons: seasonRows, discounts: discountRows };
}

export const photoUrl = (r2Key: string) => `/photos/${r2Key}`;
