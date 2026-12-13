import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "~/db/schema";

export const db = () => drizzle(env.DB, { schema });
export type Db = ReturnType<typeof db>;

// `wrangler types` infers literal types from wrangler.jsonc; these are plain
// strings that differ per environment.
export const config = {
  get siteUrl(): string {
    return (env.SITE_URL as string).replace(/\/$/, "");
  },
  get siteHost(): string {
    return new URL(this.siteUrl).host;
  },
  get emailFrom(): string {
    return env.EMAIL_FROM as string;
  },
  get accessTeamDomain(): string {
    return env.ACCESS_TEAM_DOMAIN as string;
  },
  get accessAud(): string {
    return env.ACCESS_AUD as string;
  },
};

export const nowSec = () => Math.floor(Date.now() / 1000);

// --- Settings -------------------------------------------------------------

const DEFAULTS = {
  free_cancellation_days: "7",
  owner_email: "",
  // The seller on invoices
  company_name: "",
  company_eik: "",
  company_vat: "",
  company_address: "",
  company_manager: "",
  // Percent; "0" when the company is not registered for VAT
  vat_rate: "0",
  invoice_first_number: "1",
} as const;
export type SettingKey = keyof typeof DEFAULTS;

export async function getSettings(): Promise<Record<SettingKey, string>> {
  const rows = await db().select().from(schema.settings);
  const stored = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  return { ...DEFAULTS, ...stored } as Record<SettingKey, string>;
}

export async function setSetting(key: SettingKey, value: string): Promise<void> {
  await db()
    .insert(schema.settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
}

export async function freeCancellationDays(): Promise<number> {
  const days = Number((await getSettings()).free_cancellation_days);
  return Number.isInteger(days) && days >= 0 ? days : 7;
}
