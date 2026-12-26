/**
 * Pure trip rules shared by server and client code (no Firebase imports).
 *
 * A vehicle runs ONE primary trip plus any number of attached return legs.
 */
import { tripDirectionOf } from "./trip-direction";

export type TripRole = "primary" | "return";

export interface TripLike {
  status?: string;
  tripRole?: TripRole;
  parentBookingId?: string;
  driverTripStatus?: string;
  rideStartedAt?: number;
  loadedAt?: number;
  rideEndedAt?: number;
}

/** Statuses of bookings that still need work. "delivered" means payment is due. */
export const OPEN_STATUSES = [
  "pending", "awaiting_payment", "payment_submitted", "accepted", "booked",
  "assigned", "goods_collected", "in_transit", "delivered",
];

const FINISHED = ["delivered", "completed", "cancelled"];
// Older and newer apps name a running trip differently; all of them are running
const ON_ROAD = ["in_transit", "goods_collected", "loaded", "started", "on_trip"];

const BEFORE_TRIP = ["pending", "awaiting_payment", "payment_submitted", "accepted", "booked", "assigned"];

/**
 * A trip the driver started whose status was later moved back, for example by
 * recording a payment. The lorry is still on the road.
 */
function isInterruptedTrip(b: TripLike): boolean {
  return (
    ["accepted", "booked", "assigned"].includes(String(b.status || "")) &&
    Number(b.rideStartedAt) > 0 &&
    !b.rideEndedAt &&
    ["accepted", "loaded"].includes(String(b.driverTripStatus || ""))
  );
}

/** True while a driver has accepted the job and not yet ended it. */
export function isActiveTrip(b: TripLike): boolean {
  return (ON_ROAD.includes(String(b.status || "")) && !FINISHED.includes(String(b.status || ""))) || isInterruptedTrip(b);
}

/**
 * The status to save when the office asks for `requested`. Payment and schedule
 * screens send a status from before the trip; a trip that has started keeps
 * running, and a finished one stays finished.
 */
export function statusAfterUpdate<S extends string>(current: TripLike | null | undefined, requested: S): S {
  if (!current || !BEFORE_TRIP.includes(requested)) return requested;
  const status = String(current.status || "");
  if (isActiveTrip(current)) return (ON_ROAD.includes(status) ? status : "in_transit") as S;
  return status === "delivered" || status === "completed" ? (status as S) : requested;
}

export function normalizeVehicleKey(plate?: string | null): string {
  return String(plate || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export type TripStage =
  | "scheduled"
  | "awaiting_driver"
  | "declined"
  | "accepted"
  | "loaded"
  | "in_transit"
  | "delivered"
  | "cancelled"
  | "not_dispatched";

export function tripStage(b: TripLike): TripStage {
  const status = String(b.status || "");
  if (status === "cancelled") return "cancelled";
  if (status === "delivered" || status === "completed") return "delivered";
  if (isActiveTrip(b)) {
    if (b.loadedAt || b.driverTripStatus === "loaded" || status === "goods_collected") return "loaded";
    if (b.driverTripStatus === "accepted") return "accepted";
    return "in_transit";
  }
  if (b.driverTripStatus === "declined") return "declined";
  if (["accepted", "assigned", "booked"].includes(status)) {
    if (b.driverTripStatus === "pending_acceptance") return "awaiting_driver";
    if (b.driverTripStatus === "scheduled" || status === "assigned") return "scheduled";
  }
  return "not_dispatched";
}

export const TRIP_STAGE_LABEL: Record<TripStage, { en: string; si: string }> = {
  scheduled: { en: "Scheduled – driver not rung yet", si: "වේලාවට සැලසුම් කර ඇත" },
  awaiting_driver: { en: "Ringing – waiting for driver to accept", si: "රියදුරුගේ පිළිගැනීම අපේක්ෂාවෙන්" },
  declined: { en: "Declined by driver", si: "රියදුරු ප්‍රතික්ෂේප කළා" },
  accepted: { en: "Accepted – heading to pickup", si: "පිළිගත්තා – බඩු ගන්නා තැනට යමින්" },
  loaded: { en: "Loaded – goods in transit", si: "බඩු පටවා ඇත – ප්‍රවාහනය වෙමින්" },
  in_transit: { en: "In transit", si: "ගමන් කරමින්" },
  delivered: { en: "Delivered", si: "භාරදී ඇත" },
  cancelled: { en: "Cancelled", si: "අවලංගුයි" },
  not_dispatched: { en: "Not yet dispatched", si: "තවම යවා නැත" },
};

/** Trip fields copied from a raw Firestore booking by every booking mapper. */
export function tripFields(data: Record<string, any>) {
  const num = (v: unknown) => (Number(v) > 0 ? Number(v) : undefined);
  return {
    tripDirection: tripDirectionOf(data.tripDirection),
    tripRole: (data.tripRole === "return" || data.tripRole === "primary" ? data.tripRole : undefined) as
      | TripRole
      | undefined,
    source: data.source === "website" ? ("website" as const) : undefined,
    parentBookingId: data.parentBookingId ? String(data.parentBookingId) : undefined,
    vehicleId: data.vehicleId ? String(data.vehicleId) : undefined,
    vehiclePlate: data.vehiclePlate ? String(data.vehiclePlate) : undefined,
    requestedVehicleType: data.requestedVehicleType ? String(data.requestedVehicleType) : undefined,
    bookingCategory: data.bookingCategory ? String(data.bookingCategory) : undefined,
    primaryBookingNumber: data.primaryBookingNumber ? String(data.primaryBookingNumber) : undefined,
    driverTripStatus: data.driverTripStatus || undefined,
    ringAt: num(data.ringAt),
    cancelReason: data.cancelReason ? String(data.cancelReason) : undefined,
    declinedByName: data.declinedByName ? String(data.declinedByName) : undefined,
    acceptedAt: num(data.acceptedAt),
    rideStartedAt: num(data.rideStartedAt),
    loadedAt: num(data.loadedAt),
    rideEndedAt: num(data.rideEndedAt),
    pickupPinned: data.pickupPinned === true,
    ...(typeof data.externalOwnerId === "string" ? { externalOwnerId: data.externalOwnerId as string } : {}),
    dropoffPinned: data.dropoffPinned === true,
  };
}

export interface TripGroup<T> {
  /** The primary booking, if it is known. */
  primary: T | null;
  /** Return legs attached to the primary. */
  legs: T[];
  key: string;
}

/**
 * Group ongoing bookings so return legs sit under their primary trip.
 * A primary that is already delivered is still shown while a leg is running.
 */
export function groupTrips<T extends TripLike & { id: string }>(ongoing: T[], all: T[]): TripGroup<T>[] {
  const byId = new Map(all.map((b) => [b.id, b]));
  const groups = new Map<string, TripGroup<T>>();
  for (const b of ongoing) {
    const rootId = b.tripRole === "return" && b.parentBookingId ? b.parentBookingId : b.id;
    if (groups.has(rootId)) continue;
    const primary = byId.get(rootId) || null;
    const legs = all
      .filter((x) => x.tripRole === "return" && x.parentBookingId === rootId && x.status !== "cancelled")
      .sort((a, c) => (a.rideStartedAt || 0) - (c.rideStartedAt || 0));
    groups.set(rootId, { key: rootId, primary, legs });
  }
  return Array.from(groups.values());
}
