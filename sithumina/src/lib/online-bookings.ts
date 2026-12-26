/**
 * A booking that came from the website, whatever has happened to it since. Its number
 * starts with STO; the first ones, made before that, are known by their saved source.
 */
export const isOnlineBooking = (b: { id?: string; source?: string }) => b.source === "website" || /^STO-/i.test(b.id || "");

/**
 * A booking a customer made on the website that the office has not accepted or rejected yet.
 *
 * Accepting saves a payment method and rejecting changes the status, so either takes it
 * off the Online Bookings list. Bookings the office makes always have a payment method.
 */
export function isNewOnlineBooking(b: {
  status?: string;
  paymentMethod?: string;
  quotedAmount?: number;
  startTime?: string;
}): boolean {
  return b.status === "pending" && !b.paymentMethod && !b.quotedAmount && !b.startTime;
}
