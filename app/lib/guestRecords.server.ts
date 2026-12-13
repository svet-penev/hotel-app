// Guest register details and invoices of a booking (admin side).

import { desc, eq } from "drizzle-orm";
import { bookingDetails, invoices } from "~/db/schema";
import type { Booking } from "./bookings.server";
import { db, getSettings } from "./config.server";
import { nightsBetween, today } from "./dates";
import { fullName, type GuestDetails } from "./guestDetails";
import { formatDate } from "./i18n";
import { nextInvoiceNumber, splitVat, type InvoiceData } from "./invoice";

export type StoredDetails = typeof bookingDetails.$inferSelect;

export async function getDetails(bookingId: string): Promise<StoredDetails | undefined> {
  const [row] = await db().select().from(bookingDetails).where(eq(bookingDetails.bookingId, bookingId));
  return row;
}

/** Create or replace a booking's details (from the admin panel). */
export async function saveDetails(bookingId: string, details: GuestDetails, ownerNotes: string): Promise<void> {
  const values = { ...details, ownerNotes };
  await db()
    .insert(bookingDetails)
    .values({ bookingId, ...values })
    .onConflictDoUpdate({ target: bookingDetails.bookingId, set: values });
}

export async function saveOwnerNotes(bookingId: string, ownerNotes: string): Promise<boolean> {
  const result = await db()
    .update(bookingDetails)
    .set({ ownerNotes })
    .where(eq(bookingDetails.bookingId, bookingId))
    .returning({ id: bookingDetails.bookingId });
  return result.length > 0;
}

export async function getInvoice(bookingId: string): Promise<{ number: string; data: InvoiceData } | undefined> {
  const [row] = await db().select().from(invoices).where(eq(invoices.bookingId, bookingId));
  return row ? { number: row.number, data: JSON.parse(row.data) as InvoiceData } : undefined;
}

export type IssueError = "no_company" | "no_details" | "not_paid" | "already_issued";

/**
 * Issue the invoice for a paid booking. Numbers are sequential; if two are
 * issued at the same moment the unique number makes one retry.
 */
export async function issueInvoice(
  booking: Booking,
  apartmentName: string,
): Promise<{ ok: true; number: string } | { ok: false; error: IssueError }> {
  // Paid (a cancelled booking that kept part of the money can be invoiced too)
  const paid =
    (booking.status === "confirmed" || booking.status === "cancelled") &&
    booking.stripePaymentIntentId &&
    booking.totalCents > booking.refundedCents;
  if (!paid) return { ok: false, error: "not_paid" };
  if (await getInvoice(booking.id)) return { ok: false, error: "already_issued" };

  const settings = await getSettings();
  if (!settings.company_name || !settings.company_eik || !settings.company_address) {
    return { ok: false, error: "no_company" };
  }
  const details = await getDetails(booking.id);
  if (!details) return { ok: false, error: "no_details" };

  const vatRate = Math.max(0, Number(settings.vat_rate) || 0);
  const totalCents = booking.totalCents - booking.refundedCents;
  const nights = nightsBetween(booking.checkIn, booking.checkOut).length;
  const company = details.invoiceWanted;
  const buyer = company
    ? {
        name: details.invoiceCompany,
        idLabel: "ЕИК",
        id: details.invoiceEik,
        vat: details.invoiceVat,
        address: details.invoiceAddress,
        manager: details.invoiceManager,
      }
    : {
        name: fullName(details),
        idLabel: details.egn ? "ЕГН" : "Документ №",
        id: details.egn || details.idNumber,
        vat: "",
        address: details.address,
        manager: "",
      };

  for (let attempt = 0; attempt < 3; attempt++) {
    const [last] = await db()
      .select({ number: invoices.number })
      .from(invoices)
      .orderBy(desc(invoices.number))
      .limit(1);
    const number = nextInvoiceNumber(last?.number ?? null, Number(settings.invoice_first_number) || 1);
    const data: InvoiceData = {
      number,
      date: today(),
      seller: {
        name: settings.company_name,
        idLabel: "ЕИК",
        id: settings.company_eik,
        vat: settings.company_vat,
        address: settings.company_address,
        manager: settings.company_manager,
      },
      buyer,
      line: {
        description: `Нощувки в апартамент „${apartmentName}“, ${formatDate(booking.checkIn, "bg")} – ${formatDate(
          booking.checkOut,
          "bg",
        )} (${nights} нощувки, ${booking.guests} гости)`,
        quantity: 1,
        totalCents,
      },
      vatRate,
      ...splitVat(totalCents, vatRate),
      totalCents,
      payment: "С банкова карта",
      vatNote: vatRate > 0 ? "" : "Основание за неначисляване на ДДС: чл. 113, ал. 9 от ЗДДС",
      bookingRef: booking.id.slice(0, 8).toUpperCase(),
    };
    try {
      await db().insert(invoices).values({ number, bookingId: booking.id, data: JSON.stringify(data) });
      return { ok: true, number };
    } catch (error) {
      if (await getInvoice(booking.id)) return { ok: false, error: "already_issued" };
      if (attempt === 2) throw error;
    }
  }
  throw new Error("unreachable");
}
