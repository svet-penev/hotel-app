import { useMemo, useState } from "react";
import { countryOptions } from "~/lib/guestDetails";
import { INTL_LOCALES, translator, type Locale } from "~/lib/i18n";

/**
 * The guest register and invoice fields of the booking form. The EGN field
 * shows only for Bulgarian citizens, the company fields only when an invoice
 * is wanted.
 */
export function GuestDetailsFields({ locale, today }: { locale: Locale; today: string }) {
  const t = translator(locale);
  const countries = useMemo(() => countryOptions(INTL_LOCALES[locale]), [locale]);
  const [nationality, setNationality] = useState(locale === "ro" ? "RO" : locale === "bg" ? "BG" : "");
  const [invoice, setInvoice] = useState(false);

  const field = (
    name: string,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
    hint?: string,
  ) => (
    <div className={props.hidden ? "hidden" : ""}>
      <label className="label" htmlFor={name}>{label}</label>
      <input className="input" id={name} name={name} {...props} hidden={undefined} />
      {hint && <p className="mt-1 font-sans text-[11px] leading-snug text-ink/55">{hint}</p>}
    </div>
  );

  return (
    <>
      {/* Names as in the ID document */}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
        {field("firstName", t("form.firstName"), { autoComplete: "given-name", maxLength: 80, required: true })}
        {field("middleName", t("form.middleName"), { autoComplete: "additional-name", maxLength: 80 })}
        {field("lastName", t("form.lastName"), { autoComplete: "family-name", maxLength: 80, required: true })}
      </div>

      <BirthDateField locale={locale} label={t("form.birthDate")} today={today} />
      <div>
        <div>
          <label className="label" htmlFor="nationality">{t("form.nationality")}</label>
          <select
            className="input"
            id="nationality"
            name="nationality"
            required
            value={nationality}
            onChange={(event) => setNationality(event.target.value)}
          >
            <option value="" disabled>{t("form.choose")}</option>
            {countries.map((country) => (
              <option key={country.code} value={country.code}>{country.name}</option>
            ))}
          </select>
        </div>
      </div>

      {nationality === "BG" &&
        field("egn", t("form.egn"), { inputMode: "numeric", pattern: "\\d{10}", maxLength: 10, required: true })}

      {field("idNumber", t("form.idNumber"), { maxLength: 20, required: true, autoCapitalize: "characters" }, t("form.idHint"))}
      {field("address", t("form.address"), { autoComplete: "street-address", maxLength: 300, required: true })}

      {field("arrivalTime", t("form.arrivalTime"), { type: "time", step: 900 })}
      <div>
        <label className="label" htmlFor="guestNotes">{t("form.notes")}</label>
        <textarea className="input min-h-20" id="guestNotes" name="guestNotes" maxLength={1000} placeholder={t("form.notesPlaceholder")} />
      </div>

      {/* Invoice for a company */}
      <label className="flex items-start gap-2.5 text-sm text-stone-700">
        <input
          type="checkbox"
          name="invoiceWanted"
          checked={invoice}
          onChange={(event) => setInvoice(event.target.checked)}
          className="mt-0.5 h-4 w-4 accent-brand-600"
        />
        <span>{t("form.invoiceWanted")}</span>
      </label>
      {invoice && (
        <div className="space-y-3 border-l-2 border-mustard/60 pl-3">
          {field("invoiceCompany", t("form.invoiceCompany"), { autoComplete: "organization", maxLength: 200, required: true })}
          <div className="grid grid-cols-2 gap-3">
            {field("invoiceEik", t("form.invoiceEik"), { inputMode: "numeric", pattern: "\\d{9}|\\d{13}", maxLength: 13, required: true })}
            {field("invoiceVat", t("form.invoiceVat"), { maxLength: 15, placeholder: "BG123456789" })}
          </div>
          {field("invoiceAddress", t("form.invoiceAddress"), { maxLength: 300, required: true })}
          {field("invoiceManager", t("form.invoiceManager"), { maxLength: 120, required: true })}
        </div>
      )}

      <p className="font-sans text-[11px] leading-snug text-ink/55">{t("form.registerNote")}</p>
    </>
  );
}

/**
 * Date of birth as day, month and year in the page's language (the browser's
 * own date box shows its format in the browser's language). Sends "YYYY-MM-DD".
 */
function BirthDateField({ locale, label, today }: { locale: Locale; label: string; today: string }) {
  const t = translator(locale);
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const monthNames = useMemo(() => {
    const format = new Intl.DateTimeFormat(INTL_LOCALES[locale], { month: "long", timeZone: "UTC" });
    return Array.from({ length: 12 }, (_, i) => format.format(new Date(Date.UTC(2000, i, 1))));
  }, [locale]);
  const lastYear = Number(today.slice(0, 4));
  const years = Array.from({ length: lastYear - 1900 + 1 }, (_, i) => String(lastYear - i));
  const value = day && month && year ? `${year}-${month}-${day}` : "";

  return (
    <div>
      <p className="label" id="birthDate-label">{label}</p>
      <input type="hidden" name="birthDate" value={value} />
      <div className="grid grid-cols-[4.5rem_1fr_5.5rem] gap-2" role="group" aria-labelledby="birthDate-label">
        <select className="input" aria-label={t("form.day")} value={day} onChange={(e) => setDay(e.target.value)} required>
          <option value="" disabled>{t("form.day")}</option>
          {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0")).map((d) => (
            <option key={d} value={d}>{Number(d)}</option>
          ))}
        </select>
        <select className="input" aria-label={t("form.month")} value={month} onChange={(e) => setMonth(e.target.value)} required>
          <option value="" disabled>{t("form.month")}</option>
          {monthNames.map((name, i) => (
            <option key={name} value={String(i + 1).padStart(2, "0")}>{name}</option>
          ))}
        </select>
        <select className="input" aria-label={t("form.year")} value={year} onChange={(e) => setYear(e.target.value)} required>
          <option value="" disabled>{t("form.year")}</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>
    </div>
  );
}
