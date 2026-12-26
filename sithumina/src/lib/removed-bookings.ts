/**
 * Bookings the office cancelled or deleted, with the reason. Pure code, no Firebase.
 *
 * A deleted booking is only known from its complaints record. A cancelled one
 * still exists, so its own status decides: a restored booking is not listed.
 */
import type { StoredBooking, StoredComplaint } from "./server-store";

export interface RemovedBooking {
  id: string;
  kind: "Cancelled" | "Deleted";
  customerName: string;
  customerPhone: string;
  pickup: string;
  delivery: string;
  date: string;
  amount: number;
  reason: string;
  at: number;
}

export function removedBookings(
  bookings: StoredBooking[],
  complaints: StoredComplaint[]
): RemovedBooking[] {
  const existing = new Map(bookings.map((b) => [b.id, b]));
  const result = new Map<string, RemovedBooking>();
  const seen = new Set<string>();
  for (const c of [...complaints].sort((a, b) => b.deletedAt - a.deletedAt)) {
    // Only the newest record of a booking counts
    if (!c.bookingId || seen.has(c.bookingId)) continue;
    seen.add(c.bookingId);
    const b = existing.get(c.bookingId);
    if (b ? b.status !== "cancelled" : c.restoredAt) continue;
    result.set(c.bookingId, {
      id: c.bookingId,
      kind: b || c.type === "cancelled" ? "Cancelled" : "Deleted",
      customerName: c.customerName,
      customerPhone: c.customerPhone,
      pickup: c.pickupCity,
      delivery: c.deliveryCity,
      date: c.date,
      amount: Number(c.quotedAmount) || 0,
      reason: c.reason,
      at: c.deletedAt,
    });
  }
  for (const b of bookings) {
    if (b.status !== "cancelled" || result.has(b.id)) continue;
    result.set(b.id, {
      id: b.id,
      kind: "Cancelled",
      customerName: b.customerName,
      customerPhone: b.customerPhone,
      pickup: b.pickupCity,
      delivery: b.deliveryCity,
      date: b.date || "",
      amount: Number(b.quotedAmount) || 0,
      reason: b.cancelReason || "Not recorded",
      at: Number(b.updatedAt) || Number(b.createdAt) || 0,
    });
  }
  return [...result.values()].sort((a, b) => b.at - a.at);
}
