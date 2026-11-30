/**
 * TEMPORARY: data resets used during live testing. To remove the feature, delete
 * this file, actions/test-reset.ts and components/admin/DataReset.tsx.
 *
 * Riders, outside employees, vehicles and customer accounts are never deleted.
 * Both resets can safely be run again if one stops part way.
 *
 * Not a "use server" module: callers apply their own role checks.
 */
import { FieldValue, type DocumentData, type UpdateData } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";

/** Firestore accepts at most 500 writes in one batch. */
const BATCH_SIZE = 400;

/** Update every document the patch function returns changes for. */
async function patchAll(
  collectionName: string,
  patch: (data: DocumentData) => UpdateData<DocumentData> | null
): Promise<number> {
  const db = adminDb();
  const snap = await db.collection(collectionName).get();
  const changes = snap.docs.flatMap((d) => {
    const update = patch(d.data());
    return update ? [{ ref: d.ref, update }] : [];
  });
  for (let i = 0; i < changes.length; i += BATCH_SIZE) {
    const batch = db.batch();
    for (const { ref, update } of changes.slice(i, i + BATCH_SIZE)) batch.update(ref, update);
    await batch.commit();
  }
  return changes.length;
}

/** Delete a whole collection, including subcollections such as payment slip pages. */
async function empty(collectionName: string): Promise<number> {
  const db = adminDb();
  const ref = db.collection(collectionName);
  const { count } = (await ref.count().get()).data();
  await db.recursiveDelete(ref);
  return count;
}

const removed = (fields: string[]) => Object.fromEntries(fields.map((f) => [f, FieldValue.delete()]));

/* ----------------------------------------------- Bookings and dispatches */

/** Details of one live trip. The vehicle's own route and base town are kept. */
const LIVE_TRIP_FIELDS = [
  "destination", "finalDestination", "endLocation", "endLat", "endLng", "travelRoute",
  "viaWaypoints", "emptyTime", "returnRoute", "availableSpace", "availableWeight", "availableCapacityKg",
];

/** A vehicle that is off the live map and on no trip. */
const parked = (vehicle: DocumentData) => {
  // An owner who marked themselves unavailable stays unavailable
  const unavailable = vehicle.isAvailable === false;
  return {
    ...removed(LIVE_TRIP_FIELDS),
    status: unavailable ? "on_trip" : "empty",
    lastUpdated: unavailable ? "Unavailable" : "Available",
    isLive: false,
    isOnline: false,
    speedKmH: 0,
    heading: 0,
    updatedAt: Date.now(),
  };
};

export async function deleteAllBookings() {
  // Wallet and refund records are money, so they stay. They are unlinked from
  // the booking number: otherwise the next ST-BK-10001 would inherit the old
  // booking's commission and never be charged.
  const unlink = (record: DocumentData) =>
    record.bookingId ? { bookingId: FieldValue.delete(), deletedBookingId: record.bookingId } : null;
  await patchAll("commission_transactions", unlink);
  await patchAll("payment_reversals", unlink);

  // Dispatches go first, which stops any phone that is ringing
  const dispatches = await empty("dispatches");
  const bookings = await empty("bookings");
  const liveTrips = await empty("active_trips");
  const paymentSlips = await empty("payment_slips");
  const complaints = await empty("complaints");
  // Also keyed by booking number, so none may outlive the bookings
  await empty("booking_notices");
  await empty("commission_state");
  await empty("driver_trip_locks");

  const vehicles = (await patchAll("lorries", parked)) + (await patchAll("lorries_live", parked));

  // Last, so numbers restart only once nothing refers to the old ones
  await adminDb().doc("counters/booking_ids").set({ last: 10000, updatedAt: Date.now() });

  return { bookings, dispatches, liveTrips, paymentSlips, complaints, vehicles };
}

/* ----------------------------------------------------- Finance and revenue */

const BOOKING_MONEY_FIELDS = [
  "quotedAmount", "quotedAt", "advanceAmount", "pendingAmount",
  "paymentMethod", "paymentBankUsed", "finalPaymentMethod", "finalPaymentBankUsed", "finalPaymentAt",
  "paymentSlipId", "paymentSlipName", "paymentSlipType", "paymentSlipSize", "paymentSlipUploadedAt",
  "paymentRejectReason", "paymentApprovedAt", "paymentSlipDeletedAt",
  "cashCollectedAt", "cashCollectedBy", "cashCollectedAmount",
];

export async function resetAllFinance() {
  // Prices and payments go with the revenue they produce. A booking waiting on a
  // price or slip that no longer exists returns to "pending".
  const bookings = await patchAll("bookings", (b) => {
    const present = BOOKING_MONEY_FIELDS.filter((f) => b[f] !== undefined);
    const waiting = b.status === "awaiting_payment" || b.status === "payment_submitted";
    const hasSlipStatus = Boolean(b.paymentSlipStatus) && b.paymentSlipStatus !== "none";
    if (present.length === 0 && !waiting && !hasSlipStatus) return null;
    return {
      ...removed(present),
      paymentSlipStatus: "none",
      ...(waiting ? { status: "pending" } : {}),
      updatedAt: Date.now(),
    };
  });
  // Drivers must not be asked to collect cash that was cleared
  await patchAll("dispatches", () => ({
    ...removed(["quotedAmount", "advanceAmount", "pendingAmount", "paymentSlipId"]),
    cashDue: 0,
    hasPaymentSlip: false,
    paymentSlipStatus: "",
    updatedAt: Date.now(),
  }));

  const walletEntries = await empty("commission_transactions");
  await empty("commission_state");
  const refunds = await empty("payment_reversals");
  const topupSlips = await empty("outside_topup_slips");
  const paymentSlips = await empty("payment_slips");

  const owners = await patchAll("outside_employees", () => ({
    balance: 0,
    totalCommissionDeducted: 0,
    totalHiresCompleted: 0,
    updatedAt: Date.now(),
  }));

  return { bookings, walletEntries, refunds, topupSlips, paymentSlips, owners };
}
