/**
 * A rider's exact pin for one end of their booking, dropped on the Driver App's map.
 * The text the office typed is kept as it is; the pin adds the exact position, and
 * the rider's own name for it, so navigation and the job map go to the right spot.
 * Nothing here is shown on the public map.
 */
import { db, doc, getDoc, setDoc } from "@/lib/fs-server";
import { validPoint, type TripEnd } from "@/lib/geo-places";

export class PinError extends Error {}

const CLOSED = ["cancelled", "delivered", "completed"];

export interface TripPin {
  dispatchId: string;
  end: TripEnd;
  lat: unknown;
  lng: unknown;
  label?: unknown;
}

/** The fields saved for a pinned end, on the dispatch and on the booking. */
export function pinFields(end: TripEnd, point: { lat: number; lng: number }, label: string) {
  return end === "pickup"
    ? { pickupLat: point.lat, pickupLng: point.lng, pickupPinned: true, pickupFromGps: true, pickupPinLabel: label }
    : {
        deliveryLat: point.lat,
        deliveryLng: point.lng,
        dropoffLat: point.lat,
        dropoffLng: point.lng,
        dropoffPinned: true,
        dropoffPinLabel: label,
      };
}

export async function saveTripPin(pin: TripPin, driverId: string | null): Promise<{ bookingId: string }> {
  const point = validPoint(pin.lat, pin.lng);
  if (!point) throw new PinError("Place the pin inside Sri Lanka.");
  if (pin.end !== "pickup" && pin.end !== "dropoff") throw new PinError("Say which end of the trip this is.");
  const label = String(pin.label ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  const dispatchId = String(pin.dispatchId || "");
  if (!dispatchId || dispatchId.includes("/")) throw new PinError("This job is no longer available.");

  const dispatch = (await getDoc(doc(db, "dispatches", dispatchId))).data();
  if (!dispatch) throw new PinError("This job is no longer available.");
  if (driverId !== null && String(dispatch.driverId || "") !== driverId) {
    throw new PinError("This job is assigned to another rider.");
  }
  const bookingId = String(dispatch.bookingId || dispatchId.replace(/^dispatch-/, ""));
  const booking = (await getDoc(doc(db, "bookings", bookingId))).data();
  if (!booking || CLOSED.includes(String(booking.status || ""))) throw new PinError("This booking is already closed.");

  const fields = { ...pinFields(pin.end, point, label), updatedAt: Date.now() };
  await Promise.all([
    setDoc(doc(db, "dispatches", dispatchId), fields, { merge: true }),
    setDoc(doc(db, "bookings", bookingId), fields, { merge: true }),
  ]);
  return { bookingId };
}
