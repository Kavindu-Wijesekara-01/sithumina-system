/**
 * Shared (en-route) loads: a booking made on a lorry that is already running a
 * primary trip. The website and the Driver App keep identical copies of this file.
 */
export const SHARED_LOAD = "shared_en_route";

export interface SharedLoadFields {
  bookingCategory?: string;
  primaryBookingNumber?: string;
}

/** The primary booking a shared load was added to, or "" for any other booking. */
export function primaryBookingOf(booking: SharedLoadFields | null | undefined): string {
  return booking?.bookingCategory === SHARED_LOAD ? String(booking.primaryBookingNumber || "") : "";
}

export const sharedLoadLabel = (primaryBookingNumber: string) =>
  `Linked to Primary Booking #${primaryBookingNumber}`;
