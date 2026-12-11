import type { BookingStatus } from "~/db/schema";
import { addDays } from "./dates";

export interface CancellationTerms {
  /** Guests can cancel a confirmed booking online until the day before arrival. */
  canCancel: boolean;
  /** What the guest gets back if they cancel today. */
  refundCents: number;
  /** Last day on which cancelling is free. */
  freeUntil: string;
}

/**
 * The cancellation policy: a full refund up to `freeDays` days before
 * check-in, nothing after that.
 */
export function cancellationTerms(
  booking: {
    status: BookingStatus;
    checkIn: string;
    totalCents: number;
    refundedCents: number;
  },
  todayDate: string,
  freeDays: number,
): CancellationTerms {
  const freeUntil = addDays(booking.checkIn, -freeDays);
  const canCancel = booking.status === "confirmed" && todayDate < booking.checkIn;
  const refundCents =
    canCancel && todayDate <= freeUntil
      ? Math.max(0, booking.totalCents - booking.refundedCents)
      : 0;
  return { canCancel, refundCents, freeUntil };
}
