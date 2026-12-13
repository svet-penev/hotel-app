import { describe, expect, it } from "vitest";
import { egnBirthDate, fullName, isValidEik, parseGuestDetails } from "~/lib/guestDetails";
import { nextInvoiceNumber, splitVat } from "~/lib/invoice";

/** Append the check digit to the first 9 digits of an EGN. */
function egn(first9: string): string {
  const weights = [2, 4, 8, 5, 10, 9, 7, 3, 6];
  const sum = weights.reduce((s, w, i) => s + w * Number(first9[i]), 0);
  return first9 + ((sum % 11) % 10);
}

/** Append the check digit to the first 8 digits of a 9-digit EIK. */
function eik(first8: string): string {
  const d = [...first8].map(Number);
  let r = d.reduce((s, x, i) => s + (i + 1) * x, 0) % 11;
  if (r === 10) r = (d.reduce((s, x, i) => s + (i + 3) * x, 0) % 11) % 10;
  return first8 + r;
}

const today = "2026-12-13";

function form(values: Record<string, string>) {
  const base: Record<string, string> = {
    firstName: "Ivan",
    middleName: "Petrov",
    lastName: "Ivanov",
    birthDate: "1985-03-21",
    nationality: "BG",
    egn: egn("850321123"),
    idNumber: "645123456",
    address: "ul. Gurko 5, Veliko Tarnovo",
    arrivalTime: "15:30",
    guestNotes: "",
    ...values,
  };
  return (name: string) => base[name] ?? "";
}

describe("EGN", () => {
  it("reads the birth date, including the 2000s and 1800s month offsets", () => {
    expect(egnBirthDate(egn("850321123"))).toBe("1985-03-21");
    expect(egnBirthDate(egn("024515123"))).toBe("2002-05-15");
    expect(egnBirthDate(egn("992215123"))).toBe("1899-02-15");
  });

  it("rejects a wrong check digit, letters and impossible dates", () => {
    const good = egn("850321123");
    const bad = good.slice(0, 9) + ((Number(good[9]) + 1) % 10);
    expect(egnBirthDate(bad)).toBeNull();
    expect(egnBirthDate("85032112A4")).toBeNull();
    expect(egnBirthDate(egn("850231123"))).toBeNull(); // 31 February
  });
});

describe("EIK", () => {
  it("accepts a valid 9-digit number and rejects a wrong check digit", () => {
    const good = eik("12345678");
    expect(isValidEik(good)).toBe(true);
    expect(isValidEik(good.slice(0, 8) + ((Number(good[8]) + 1) % 10))).toBe(false);
    expect(isValidEik("12345")).toBe(false);
  });
});

describe("parseGuestDetails", () => {
  it("accepts a complete Bulgarian guest and builds the full name", () => {
    const result = parseGuestDetails(form({}), today);
    expect(result.ok).toBe(true);
    if (result.ok) expect(fullName(result.details)).toBe("Ivan Petrov Ivanov");
  });

  it("requires an EGN that matches the birth date for Bulgarians only", () => {
    expect(parseGuestDetails(form({ egn: "" }), today)).toEqual({ ok: false, error: "egn" });
    expect(parseGuestDetails(form({ birthDate: "1985-03-22" }), today)).toEqual({ ok: false, error: "egn_birth_date" });
    const foreign = parseGuestDetails(form({ nationality: "RO", egn: "1234" }), today);
    expect(foreign.ok && foreign.details.egn).toBe("");
  });

  it("refuses future birth dates and bad arrival times", () => {
    expect(parseGuestDetails(form({ nationality: "DE", birthDate: "2027-01-01" }), today)).toEqual({ ok: false, error: "birth_date" });
    expect(parseGuestDetails(form({ arrivalTime: "25:00" }), today)).toEqual({ ok: false, error: "arrival_time" });
  });

  it("checks company details only when an invoice is wanted", () => {
    expect(parseGuestDetails(form({ invoiceWanted: "on", invoiceCompany: "Firma OOD", invoiceEik: "123" }), today)).toEqual({
      ok: false,
      error: "invoice_eik",
    });
    const ok = parseGuestDetails(
      form({
        invoiceWanted: "on",
        invoiceCompany: "Firma OOD",
        invoiceEik: eik("12345678"),
        invoiceAddress: "Sofia, bul. Vitosha 1",
        invoiceManager: "Ivan Ivanov",
      }),
      today,
    );
    expect(ok.ok).toBe(true);
    const none = parseGuestDetails(form({ invoiceCompany: "ignored" }), today);
    expect(none.ok && none.details.invoiceCompany).toBe("");
  });
});

describe("invoices", () => {
  it("splits a price that includes VAT", () => {
    expect(splitVat(36000, 9)).toEqual({ baseCents: 33028, vatCents: 2972 });
    expect(splitVat(36000, 0)).toEqual({ baseCents: 36000, vatCents: 0 });
  });

  it("numbers invoices with 10 digits, continuing from the highest", () => {
    expect(nextInvoiceNumber(null, 1)).toBe("0000000001");
    expect(nextInvoiceNumber(null, 125)).toBe("0000000125");
    expect(nextInvoiceNumber("0000000125", 1)).toBe("0000000126");
  });
});
