// Guest register and invoice details from the booking form: parsing and
// checks. Pure functions, shared by the site, the admin panel and tests.

/** ISO 3166-1 alpha-2 codes offered as nationalities (names come from Intl). */
export const COUNTRY_CODES = (
  "AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO " +
  "CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HN HR HT HU ID " +
  "IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK " +
  "ML MM MN MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PS PT PW PY QA RO RS RU RW SA SB " +
  "SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN " +
  "VU WS XK YE ZA ZM ZW"
).split(" ");

/** Countries sorted by their name in the given language, Bulgaria and Romania first. */
export function countryOptions(intlLocale: string): { code: string; name: string }[] {
  const names = new Intl.DisplayNames([intlLocale], { type: "region" });
  const name = (code: string) => (code === "XK" ? names.of("XK") ?? "Kosovo" : names.of(code) ?? code);
  const first = ["BG", "RO"];
  const rest = COUNTRY_CODES.filter((code) => !first.includes(code))
    .map((code) => ({ code, name: name(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, intlLocale));
  return [...first.map((code) => ({ code, name: name(code) })), ...rest];
}

const EGN_WEIGHTS = [2, 4, 8, 5, 10, 9, 7, 3, 6];

/**
 * The birth date in a Bulgarian personal number (EGN), or null when the
 * number is not valid (format, date or check digit).
 */
export function egnBirthDate(egn: string): string | null {
  if (!/^\d{10}$/.test(egn)) return null;
  const digits = [...egn].map(Number);
  const sum = EGN_WEIGHTS.reduce((total, weight, i) => total + weight * digits[i], 0);
  if ((sum % 11) % 10 !== digits[9]) return null;

  let year = Number(egn.slice(0, 2));
  let month = Number(egn.slice(2, 4));
  const day = Number(egn.slice(4, 6));
  if (month > 40) {
    year += 2000;
    month -= 40;
  } else if (month > 20) {
    year += 1800;
    month -= 20;
  } else {
    year += 1900;
  }
  const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return isRealDate(date) ? date : null;
}

/** A Bulgarian company number (EIK/BULSTAT): 9 or 13 digits with valid check digits. */
export function isValidEik(eik: string): boolean {
  if (!/^(\d{9}|\d{13})$/.test(eik)) return false;
  const d = [...eik].map(Number);
  const check = (weights: number[], fallback: number[], from = 0) => {
    let r = weights.reduce((s, w, i) => s + w * d[from + i], 0) % 11;
    if (r === 10) r = fallback.reduce((s, w, i) => s + w * d[from + i], 0) % 11 % 10;
    return r;
  };
  if (check([1, 2, 3, 4, 5, 6, 7, 8], [3, 4, 5, 6, 7, 8, 9, 10]) !== d[8]) return false;
  if (eik.length === 9) return true;
  const r = [2, 7, 3, 5].reduce((s, w, i) => s + w * d[8 + i], 0) % 11;
  const last = r === 10 ? [4, 9, 5, 7].reduce((s, w, i) => s + w * d[8 + i], 0) % 11 % 10 : r;
  return last === d[12];
}

export function isRealDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export interface GuestDetails {
  firstName: string;
  middleName: string;
  lastName: string;
  birthDate: string;
  nationality: string;
  egn: string;
  idNumber: string;
  address: string;
  arrivalTime: string;
  guestNotes: string;
  invoiceWanted: boolean;
  invoiceCompany: string;
  invoiceEik: string;
  invoiceVat: string;
  invoiceAddress: string;
  invoiceManager: string;
}

/** The error codes, each with a message `error.<code>` in the locale files. */
export type GuestDetailsError =
  | "first_name"
  | "last_name"
  | "birth_date"
  | "nationality"
  | "egn"
  | "egn_birth_date"
  | "id_number"
  | "address"
  | "arrival_time"
  | "invoice_company"
  | "invoice_eik"
  | "invoice_vat"
  | "invoice_address"
  | "invoice_manager";

/**
 * Read and check the details. `today` is "YYYY-MM-DD", used to refuse birth
 * dates in the future.
 */
export function parseGuestDetails(
  get: (name: string) => string,
  today: string,
): { ok: true; details: GuestDetails } | { ok: false; error: GuestDetailsError } {
  const text = (name: string, max = 200) => get(name).trim().replace(/\s+/g, " ").slice(0, max);
  const details: GuestDetails = {
    firstName: text("firstName", 80),
    middleName: text("middleName", 80),
    lastName: text("lastName", 80),
    birthDate: text("birthDate", 10),
    nationality: text("nationality", 2).toUpperCase(),
    egn: text("egn", 10),
    idNumber: text("idNumber", 20).toUpperCase(),
    address: text("address", 300),
    arrivalTime: text("arrivalTime", 5),
    guestNotes: get("guestNotes").trim().slice(0, 1000),
    invoiceWanted: get("invoiceWanted") === "on",
    invoiceCompany: text("invoiceCompany"),
    invoiceEik: text("invoiceEik", 13).replace(/\s/g, ""),
    invoiceVat: text("invoiceVat", 15).replace(/\s/g, "").toUpperCase(),
    invoiceAddress: text("invoiceAddress", 300),
    invoiceManager: text("invoiceManager", 120),
  };
  const fail = (error: GuestDetailsError) => ({ ok: false as const, error });

  if (!details.firstName) return fail("first_name");
  if (!details.lastName) return fail("last_name");
  if (!isRealDate(details.birthDate) || details.birthDate >= today || details.birthDate < "1900-01-01") {
    return fail("birth_date");
  }
  if (!COUNTRY_CODES.includes(details.nationality)) return fail("nationality");
  if (details.nationality === "BG") {
    const fromEgn = egnBirthDate(details.egn);
    if (!fromEgn) return fail("egn");
    if (fromEgn !== details.birthDate) return fail("egn_birth_date");
  } else {
    details.egn = "";
  }
  if (!/^[A-Z0-9-]{5,20}$/.test(details.idNumber)) return fail("id_number");
  if (details.address.length < 5) return fail("address");
  if (details.arrivalTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(details.arrivalTime)) return fail("arrival_time");

  if (details.invoiceWanted) {
    if (!details.invoiceCompany) return fail("invoice_company");
    if (!isValidEik(details.invoiceEik)) return fail("invoice_eik");
    if (details.invoiceVat && !/^[A-Z]{2}[A-Z0-9]{2,13}$/.test(details.invoiceVat)) return fail("invoice_vat");
    if (details.invoiceAddress.length < 5) return fail("invoice_address");
    if (!details.invoiceManager) return fail("invoice_manager");
  } else {
    details.invoiceCompany = details.invoiceEik = details.invoiceVat = details.invoiceAddress = details.invoiceManager = "";
  }
  return { ok: true, details };
}

/** "Ivan Petrov Ivanov" */
export function fullName(details: Pick<GuestDetails, "firstName" | "middleName" | "lastName">): string {
  return [details.firstName, details.middleName, details.lastName].filter(Boolean).join(" ");
}
