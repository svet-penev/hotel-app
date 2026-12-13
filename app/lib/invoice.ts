// Invoices: pure helpers (numbering and VAT), shared by the server and tests.

export interface InvoiceParty {
  name: string;
  /** EIK / BULSTAT, or EGN for a private person */
  idLabel: string;
  id: string;
  vat: string;
  address: string;
  manager: string;
}

export interface InvoiceData {
  number: string;
  /** "YYYY-MM-DD": date of issue, also the date of the taxable event */
  date: string;
  seller: InvoiceParty;
  buyer: InvoiceParty;
  line: { description: string; quantity: number; totalCents: number };
  /** Percent, 0 when the seller is not registered for VAT */
  vatRate: number;
  baseCents: number;
  vatCents: number;
  totalCents: number;
  payment: string;
  /** Legal note printed when no VAT is charged */
  vatNote: string;
  bookingRef: string;
}

/** Split a price that includes VAT into net amount and VAT. */
export function splitVat(totalCents: number, ratePercent: number): { baseCents: number; vatCents: number } {
  if (ratePercent <= 0) return { baseCents: totalCents, vatCents: 0 };
  const baseCents = Math.round((totalCents * 100) / (100 + ratePercent));
  return { baseCents, vatCents: totalCents - baseCents };
}

/**
 * The next invoice number: 10 digits, one after the highest issued, or the
 * configured first number when none has been issued yet.
 */
export function nextInvoiceNumber(highestIssued: string | null, firstNumber: number): string {
  const next = highestIssued ? Number(highestIssued) + 1 : Math.max(1, firstNumber);
  return String(next).padStart(10, "0");
}
