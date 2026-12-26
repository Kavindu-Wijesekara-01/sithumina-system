"use server";

import { isNewOnlineBooking } from "@/lib/online-bookings";
import { authorize, driverOwnsBooking, getSession, FORBIDDEN } from "@/lib/auth/server";
import { revalidatePath } from "next/cache";
import { findVehicleDocs, isOutsideRecord } from "@/lib/vehicle-docs";
import { ensureDriverRecord } from "@/lib/riders";
import { clearCancellation, listCustomerNotices, recordCancellation, type BookingNotice } from "@/lib/cancellations";
import {
  createBookingInStore,
  getStoredBooking,
  updateBookingStatusInStore,
  upsertBookingInStore,
  getAllStoredComplaints,
  updateBookingInStore,
  updateLorryGpsInStore,
  updateLorryStatusInStore,
  StoredBooking,
  StoredComplaint,
  StoredOutsideEmployee,
  BookingStatusValue,
  PaymentSlipStatus,
  BookingPaymentMethod,
} from "@/lib/server-store";
import { findOutsideOwnerByPlate, listOutsideOwners, syncHireCommission } from "@/lib/outside-owners";
import { closeDispatchesForBooking } from "@/lib/dispatch-sync";
import { performTripAction, planTrip, refreshVehicleTripState, sharedLoadLink, TripError } from "@/lib/trip-workflow";
import { isActiveTrip, normalizeVehicleKey, statusAfterUpdate, tripFields, OPEN_STATUSES } from "@/lib/trip-state";
import { SHARED_LOAD } from "@/lib/shared-load";
import { readVehicleSpace } from "@/lib/vehicle-space";
import { bookingVehicle, vehicleFieldsFor } from "@/lib/booking-vehicle";
import { tripDirectionOf, type TripDirection } from "@/lib/trip-direction";
import { recordReversal, voidReversals } from "@/lib/reversals";
import { outstandingAmount, todayYmd } from "@/lib/ledger";
import { paymentAfterEdit, stopRideTotals } from "@/lib/stop-ride";
import { directBooking } from "@/lib/direct-booking";
import { bookingPoint, coordinateFields, dropoffFields, pickupFields } from "@/lib/geo-places";
import { editedPoint, pointFor } from "@/lib/booking-places";
import {
  normalizePhoneNumber,
  phonesMatch,
  normalizePlate,
  getCanonicalCustomerId,
} from "@/lib/phone-utils";
import {
  assumedEndTime,
  cleanRiderName,
  findBookingScheduleConflict,
  hasAssignedRider,
  validateTimeRange,
  validateScheduleTimeAndDates,
  getDatesBetween,
} from "@/lib/booking-schedule";
import { ActionResult, BookingActionInput } from "./types";
import { helperFields } from "@/lib/helpers-needed";
import { db, orderBy, limit, type Constraint } from "@/lib/fs-server";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  getDocs,
  query,
  where,
} from "@/lib/fs-server";

function isRealDriverName(val: unknown): string {
  const s = String(val || "").trim();
  return s && s !== "Driver" && s !== "Unassigned" ? s : "";
}

function mapFirestoreBooking(
  resolvedId: string,
  data: Record<string, any>
): StoredBooking {
  const resolvedDate =
    data.date ||
    (Array.isArray(data.dates) && data.dates[0]) ||
    todayYmd(Number(data.createdAt) || Date.now());
  const resolvedDates =
    Array.isArray(data.dates) && data.dates.length > 0
      ? data.dates
      : resolvedDate
        ? [resolvedDate]
        : [];

  return {
    id: resolvedId,
    customerName: data.customerName || data.name || "Customer",
    customerPhone: String(data.customerPhone || data.phone || "").trim(),
    customerIdNumber: data.customerIdNumber ? String(data.customerIdNumber).trim() : undefined,
    pickupCity: data.pickupCity || data.pickup || "",
    deliveryCity: data.deliveryCity || data.destination || "",
    pickupLat: data.pickupLat,
    pickupLng: data.pickupLng,
    deliveryLat: data.deliveryLat,
    deliveryLng: data.deliveryLng,
    date: resolvedDate,
    dates: resolvedDates,
    startTime: data.startTime ? String(data.startTime).trim() : "",
    endTime: data.endTime ? String(data.endTime).trim() : "",
    vehicleType: data.vehicleType || "Lorry",
    packageDetails: data.packageDetails || data.notes || "",
    status: data.status || "pending",
    assignedLorryId: data.assignedLorryId || "",
    assignedDriverId: data.assignedDriverId ? String(data.assignedDriverId).trim() : "",
    assignedDriverName: isRealDriverName(data.assignedDriverName),
    assignedDriverPhone: String(data.assignedDriverPhone || "").trim(),
    assignedPlate: data.assignedPlate || data.selectedVehiclePlate || "",
    bookingType: data.bookingType || "individual_vehicle",
    ...tripFields(data),
    distanceKm:
      Number(data.distanceKm) > 0 ? Number(data.distanceKm) : undefined,
    actualDistanceKm: Number(data.actualDistanceKm) || undefined,
    cargoNature: data.cargoNature || "",
    daysNeeded: data.daysNeeded || resolvedDates.length || 1,
    cargoWeight: data.cargoWeight || data.weight || "",
    ...helperFields(data),
    estimatedHours: Number(data.estimatedHours) > 0 ? Number(data.estimatedHours) : undefined,
    extraKmRate: Number(data.extraKmRate) > 0 ? Number(data.extraKmRate) : undefined,
    extraHourRate: Number(data.extraHourRate) > 0 ? Number(data.extraHourRate) : undefined,
    baseQuotedAmount:
      typeof data.baseQuotedAmount === "number" && !Number.isNaN(data.baseQuotedAmount)
        ? data.baseQuotedAmount
        : undefined,
    extraKm: Number(data.extraKm) > 0 ? Number(data.extraKm) : undefined,
    extraHours: Number(data.extraHours) > 0 ? Number(data.extraHours) : undefined,
    extraKmCharge: Number(data.extraKmCharge) > 0 ? Number(data.extraKmCharge) : undefined,
    extraHourCharge: Number(data.extraHourCharge) > 0 ? Number(data.extraHourCharge) : undefined,
    extraChargeAmount: Number(data.extraChargeAmount) > 0 ? Number(data.extraChargeAmount) : undefined,
    extraChargeNote: data.extraChargeNote ? String(data.extraChargeNote) : undefined,
    quotedAmount:
      typeof data.quotedAmount === "number" && !Number.isNaN(data.quotedAmount)
        ? data.quotedAmount
        : undefined,
    quotedAt: Number(data.quotedAt) || undefined,
    quoteNote: data.quoteNote ? String(data.quoteNote) : undefined,
    paymentMethod: (data.paymentMethod as BookingPaymentMethod) || undefined,
    paymentBankUsed: data.paymentBankUsed ? String(data.paymentBankUsed) : undefined,
    advanceAmount:
      typeof data.advanceAmount === "number" && !Number.isNaN(data.advanceAmount)
        ? data.advanceAmount
        : undefined,
    pendingAmount:
      typeof data.pendingAmount === "number" && !Number.isNaN(data.pendingAmount)
        ? data.pendingAmount
        : undefined,
    finalPaymentMethod: (data.finalPaymentMethod as BookingPaymentMethod) || undefined,
    finalPaymentBankUsed: data.finalPaymentBankUsed ? String(data.finalPaymentBankUsed) : undefined,
    finalPaymentAt: Number(data.finalPaymentAt) || undefined,
    paymentSlipId: data.paymentSlipId ? String(data.paymentSlipId) : undefined,
    paymentSlipName: data.paymentSlipName ? String(data.paymentSlipName) : undefined,
    paymentSlipType: data.paymentSlipType ? String(data.paymentSlipType) : undefined,
    paymentSlipSize: Number(data.paymentSlipSize) || undefined,
    paymentSlipUploadedAt: Number(data.paymentSlipUploadedAt) || undefined,
    paymentSlipStatus: (data.paymentSlipStatus as PaymentSlipStatus) || undefined,
    paymentRejectReason: data.paymentRejectReason ? String(data.paymentRejectReason) : undefined,
    paymentApprovedAt: Number(data.paymentApprovedAt) || undefined,
    paymentSlipDeletedAt: Number(data.paymentSlipDeletedAt) || undefined,
    createdAt: Number(data.createdAt) || 0,
    updatedAt: Number(data.updatedAt) || Number(data.createdAt) || 0,
  };
}

async function resolveDriverMetadataForDispatch(
  lorryId?: string,
  plate?: string
): Promise<{ driverId?: string; driverName?: string; driverPhone?: string; resolvedPlate?: string; resolvedLorryId?: string }> {
  const idLower = String(lorryId || "").trim().toLowerCase();
  const lookup = String(plate || "").trim() || idLower.replace(/^lorry-/, "");
  if (!lookup) return {};

  try {
    const records = await findVehicleDocs("lorries_registry", lookup);
    const vehicle = records.find((v) => v.id.toLowerCase() === idLower) || records[0];
    const resolvedPlate = String(vehicle?.data.plate || plate || "").trim().toUpperCase();
    let driverId = String(vehicle?.data.driverId || "").trim();

    // The rider record is authoritative; fall back to whoever holds the plate
    let driver = driverId ? (await getDoc(doc(db, "drivers", driverId))).data() : undefined;
    if (!driver && resolvedPlate) {
      const match = (
        await getDocs(query(collection(db, "drivers"), where("plate", "==", resolvedPlate), limit(1)))
      ).docs[0];
      if (match) {
        driver = match.data();
        driverId = String(match.data().driverId || match.id);
      }
    }
    return {
      driverId: driverId || undefined,
      driverName: isRealDriverName(vehicle?.data.driverName) || isRealDriverName(driver?.name) || undefined,
      driverPhone: String(vehicle?.data.driverPhone || driver?.phone || "").trim() || undefined,
      resolvedPlate: resolvedPlate || undefined,
      resolvedLorryId: vehicle?.id,
    };
  } catch {
    // non-blocking metadata enrichment
    return {};
  }
}

/** Older outside vehicles flagged on the vehicle record but with no owner account. */
async function findFlaggedOutsideVehicle(plate: string) {
  const records = await findVehicleDocs("lorries", plate);
  return records.find((v) => isOutsideRecord(v.data))?.data;
}

async function syncBookingDispatchDoc(
  booking: StoredBooking,
  status: string,
  extra?: { driverId?: string; driverName?: string; driverPhone?: string; lorryId?: string; plate?: string },
  options: {
    /** The office pressed Ring Driver (or Start Ride): offer the job now. */
    ring?: boolean;
  } = {}
): Promise<void> {
  const dispatchDocId = `dispatch-${booking.id}`;

  const isLive = booking.bookingType === "live_lorry";
  const isDispatchable = [
    "accepted",
    "assigned",
    "booked",
    "goods_collected",
    "in_transit",
  ].includes(status);

  if (!isDispatchable) {
    // Finished, cancelled or pulled back: update every dispatch, including the primary one
    await closeDispatchesForBooking(booking.id, status);
    return;
  }

  const plate = (extra?.plate || booking.assignedPlate || "").trim();
  const plateNorm = normalizePlate(plate);
  const effectiveLorryId = (
    extra?.lorryId ||
    booking.assignedLorryId ||
    (plateNorm ? `lorry-${plateNorm.toLowerCase()}` : "")
  ).trim();

  // The Driver App can only read jobs that name its driver
  let resolvedDriverId = String(extra?.driverId || booking.assignedDriverId || "").trim();
  if (!resolvedDriverId && plateNorm) {
    const drivers = await getDocs(query(collection(db, "drivers"), where("plate", "==", plate.toUpperCase()), limit(1)));
    const match = drivers.docs[0];
    if (match) resolvedDriverId = String(match.data().driverId || match.id);
  }

  // Map pins live on the cloud record, which is read back after the change was saved
  const [existingSnap, cloudSnap, owner] = await Promise.all([
    getDoc(doc(db, "dispatches", dispatchDocId)),
    getDoc(doc(db, "bookings", booking.id)),
    plate ? findOutsideOwnerByPlate(plate) : Promise.resolve(null),
  ]);
  const existing = existingSnap.data();
  const cloud = cloudSnap.data() || {};
  const newDriverId = resolvedDriverId;
  // A different driver or vehicle means a fresh job that has to be accepted again
  const reassigned = Boolean(
    existing &&
      ((newDriverId && existing.driverId && String(existing.driverId) !== newDriverId) ||
        (plate && existing.assignedPlate && normalizePlate(existing.assignedPlate) !== plateNorm))
  );
  // An approved booking waits silently in the driver's Upcoming Trips. It only
  // rings after the office asks, and stays declined until someone else takes it.
  let targetDispatchStatus = "scheduled";
  if (status === "goods_collected") {
    targetDispatchStatus = "goods_collected";
  } else if (status === "in_transit") {
    targetDispatchStatus = existing?.status === "goods_collected" ? "goods_collected" : "in_transit";
  } else if (options.ring) {
    targetDispatchStatus = "pending_acceptance";
  } else if (
    !reassigned &&
    ["pending_acceptance", "declined", "accepted", "goods_collected", "in_transit"].includes(existing?.status)
  ) {
    targetDispatchStatus = existing!.status;
  }
  const isWaiting = ["scheduled", "pending_acceptance", "declined"].includes(targetDispatchStatus);

  // Tell the driver up front whether this attaches to a running trip
  let tripRole: "primary" | "return" = booking.tripRole || "primary";
  let parentBookingId = booking.parentBookingId || "";
  if (isWaiting) {
    try {
      const planned = await planTrip({ ...booking, assignedPlate: plate, assignedDriverId: newDriverId });
      tripRole = planned.role;
      parentBookingId = planned.parentBookingId;
    } catch (e) {
      if (!(e instanceof TripError)) throw e;
      // A second primary may be queued; accepting it is blocked until the current trip ends
      tripRole = "primary";
      parentBookingId = "";
    }
  }

  const resolvedDriverName =
    isRealDriverName(extra?.driverName) || isRealDriverName(booking.assignedDriverName);
  const resolvedDriverPhone =
    String(extra?.driverPhone || booking.assignedDriverPhone || "").trim();

  const hasDriver = Boolean(newDriverId || extra?.driverName || booking.assignedDriverName);
  if (effectiveLorryId && (isLive || hasDriver)) {
    const [places, vehicle] = await Promise.all([dispatchPlaces(booking, cloud), bookingVehicle(plate, effectiveLorryId)]);
    const hasSlip = Boolean(
      booking.paymentSlipId ||
      booking.paymentSlipStatus === "approved" ||
      booking.paymentSlipStatus === "pending_review" ||
      booking.paymentSlipStatus === "manual_approved" ||
      booking.paymentMethod === "cash_manual"
    );

    const dispatchPayload: Record<string, any> = {
      riderId: effectiveLorryId,
      assignedPlate: plate,
      // This booking's own lorry, which the rider uses for the trip instead of their usual one
      vehicleId: vehicle?.vehicleId || effectiveLorryId,
      vehiclePlate: plate,
      bookingId: booking.id,
      customerName: booking.customerName,
      customerPhone: booking.customerPhone,
      customerWhatsapp: booking.customerWhatsapp || "",
      pickupCity: booking.pickupCity,
      pickupLat: places.pickup?.lat ?? null,
      pickupLng: places.pickup?.lng ?? null,
      // The Driver App steers to the coordinates only when they are exact
      pickupFromGps: Boolean(places.pickup?.exact),
      externalFare: Boolean(owner),
      cashDue: outstandingAmount({ ...booking, ...cloud, id: booking.id, externalOwnerId: "" }),
      ...dropoffFields(places.dropoff),
      tripRole,
      parentBookingId,
      bookingCategory: String(cloud.bookingCategory ?? booking.bookingCategory ?? ""),
      primaryBookingNumber: String(cloud.primaryBookingNumber ?? booking.primaryBookingNumber ?? ""),
      tripDirection: tripDirectionOf(booking.tripDirection),
      distanceKm: booking.distanceKm ?? null,
      deliveryCity: booking.deliveryCity,
      cargo: booking.packageDetails || booking.cargoNature || "",
      cargoNature: booking.cargoNature || "",
      vehicleType: vehicle?.vehicleType || String(cloud.vehicleType || "") || booking.vehicleType,
      date: booking.date,
      dates: booking.dates || (booking.date ? [booking.date] : []),
      daysNeeded: booking.daysNeeded || 1,
      startTime: booking.startTime || "",
      endTime: booking.endTime || "",
      cargoWeight: booking.cargoWeight || "",
      ...helperFields(booking),
      status: targetDispatchStatus,
      ringActive: targetDispatchStatus === "pending_acceptance",
      ...(options.ring ? { ringAt: Date.now() } : {}),
      bookingType: booking.bookingType || "individual_vehicle",
      hasPaymentSlip: hasSlip,
      paymentSlipStatus: booking.paymentSlipStatus || "",
      paymentSlipId: booking.paymentSlipId || "",
      quotedAmount: booking.quotedAmount ?? null,
      pendingAmount: booking.pendingAmount ?? null,
      advanceAmount: booking.advanceAmount ?? null,
      waypoints: booking.waypoints || [],
      travelRoute: booking.travelRoute || "",
      updatedAt: Date.now(),
      createdAt: booking.createdAt || Date.now(),
    };
    if (newDriverId) dispatchPayload.driverId = newDriverId;
    if (resolvedDriverName) dispatchPayload.driverName = resolvedDriverName;
    if (resolvedDriverPhone) dispatchPayload.driverPhone = resolvedDriverPhone;

    await setDoc(doc(db, "dispatches", dispatchDocId), dispatchPayload, { merge: true });

    if (isWaiting) {
      await setDoc(
        doc(db, "bookings", booking.id),
        {
          driverTripStatus: targetDispatchStatus,
          ...(options.ring ? { ringAt: Date.now() } : {}),
          ...(targetDispatchStatus === "declined" ? {} : { declinedAt: 0, declinedByName: "" }),
        },
        { merge: true }
      );
    }
  } else if (["scheduled", "pending_acceptance"].includes(existing?.status)) {
    // No driver any more: take the offer back
    await updateDoc(doc(db, "dispatches", dispatchDocId), {
      status: "withdrawn",
      ringActive: false,
      updatedAt: Date.now(),
    });
  }

  // Sync any pre-existing dispatch docs referencing this bookingId (e.g. legacy auto-ID dispatches)
  try {
    const snap = await getDocs(
      query(collection(db, "dispatches"), where("bookingId", "==", booking.id))
    );
    for (const d of snap.docs) {
      if (d.id !== dispatchDocId) {
        const legacyUpdates: Record<string, any> = {
          status: targetDispatchStatus,
          tripDirection: tripDirectionOf(booking.tripDirection),
          updatedAt: Date.now(),
        };
        if (effectiveLorryId) legacyUpdates.riderId = effectiveLorryId;
        if (extra?.driverId) legacyUpdates.driverId = extra.driverId;
        if (resolvedDriverName) legacyUpdates.driverName = resolvedDriverName;
        if (resolvedDriverPhone) legacyUpdates.driverPhone = resolvedDriverPhone;
        if (plate) legacyUpdates.assignedPlate = plate;
        await updateDoc(doc(db, "dispatches", d.id), legacyUpdates);
      }
    }
  } catch {
    // non-blocking
  }
}

/** Both ends of a job. An end saved without a position is geocoded and kept on the booking. */
async function dispatchPlaces(booking: StoredBooking, cloud: object) {
  // The saved record wins: the object in hand may still hold a renamed place's old position
  const saved = Object.keys(cloud).length > 0 ? cloud : booking;
  const pickup = bookingPoint(saved, "pickup");
  const dropoff = bookingPoint(saved, "dropoff");
  const [newPickup, newDropoff] = await Promise.all([
    pickup ? null : pointFor(booking.pickupCity),
    dropoff ? null : pointFor(booking.deliveryCity),
  ]);
  const found = {
    ...(newPickup ? pickupFields(newPickup) : {}),
    ...(newDropoff ? dropoffFields(newDropoff) : {}),
  };
  if (newPickup || newDropoff) await setDoc(doc(db, "bookings", booking.id), found, { merge: true });
  return { pickup: pickup || newPickup, dropoff: dropoff || newDropoff };
}

/** A lorry is open to bookings unless the office marked it full. */
async function lorryHasSpace(plate: string): Promise<boolean> {
  const space = await readVehicleSpace(plate);
  return space ? space.hasAvailableSpace : true;
}

/** The booking a shared load joined belongs to another customer, so its number is left out. */
function withoutOtherBookings<T extends StoredBooking>(booking: T): T {
  return booking.bookingCategory === SHARED_LOAD
    ? { ...booking, primaryBookingNumber: undefined, parentBookingId: undefined }
    : booking;
}

/** Update the trip type on a booking's dispatch, if it has one. */
async function copyTripDirectionToDispatch(bookingId: string, tripDirection: TripDirection): Promise<void> {
  const ref = doc(db, "dispatches", `dispatch-${bookingId}`);
  if ((await getDoc(ref)).exists()) await updateDoc(ref, { tripDirection });
}

/** Run one targeted booking query. */
async function loadBookings(...constraints: Constraint[]): Promise<StoredBooking[]> {
  const snap = await getDocs(query(collection(db, "bookings"), ...constraints));
  return snap.docs
    .map((d) => mapFirestoreBooking(d.id, d.data()))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

/** Bookings that can still clash with a new schedule. */
const loadOpenBookings = () => loadBookings(where("status", "in", OPEN_STATUSES));

async function loadBooking(id: string): Promise<StoredBooking | null> {
  const snap = await getDoc(doc(db, "bookings", id));
  return snap.exists() ? mapFirestoreBooking(snap.id, snap.data()) : null;
}

const PAGE_SIZE = 500;

/**
 * High-performance Server Action to create a freight booking.
 * 1. Synchronous ultra-fast update to in-memory & persisted server store (<2ms).
 * 2. Non-blocking asynchronous mirroring to Firestore cloud database.
 * 3. Next.js cache revalidation for instant UI responsiveness.
 */
export async function createBookingAction(
  input: BookingActionInput
): Promise<ActionResult<{ id: string; trackingId: string; booking: StoredBooking }>> {
  const session = await getSession();
  const isAdmin = session?.role === "admin";
  if (!isAdmin) input = publicBookingInput(input);
  try {
    // 1. Rigorous input validation
    const pickup = input.pickup?.trim();
    const destination = input.destination?.trim();
    const rawPhone = input.phone?.trim() || "";
    const phone = normalizePhoneNumber(rawPhone) || rawPhone;
    const digitsOnly = phone.replace(/[^0-9]/g, "");
    const date = input.date?.trim() || todayYmd();
    const vehicleType = input.vehicleType?.trim() || "14ft Lorry";
    const customerName = input.customerName?.trim() || (phone ? `Customer (${phone.slice(-4)})` : "Valued Customer");
    const packageDetails = (input.notes || input.weight || "").trim();

    if (!pickup) {
      return { success: false, error: "Pickup location is required." };
    }
    if (!destination) {
      return { success: false, error: "Destination city is required." };
    }
    if (!digitsOnly || digitsOnly.length < 8) {
      return { success: false, error: "A valid phone number (at least 8-10 digits) is required." };
    }

    const accepting = input.onlineBookingId ? await loadBooking(input.onlineBookingId) : null;
    if (input.onlineBookingId && !(accepting && isNewOnlineBooking(accepting))) {
      return { success: false, error: "This online booking was already accepted, rejected or deleted." };
    }

    const bookingType = input.bookingType || "individual_vehicle";
    // A ride already over: its times, extras and payment are worked out here, and its slot is not checked
    const plateGiven = String(input.assignedPlate || "").trim();
    const finished = input.direct
      ? directBooking(input, { ownerCollects: Boolean(plateGiven && (await findOutsideOwnerByPlate(plateGiven))) })
      : null;
    if (finished && !finished.ok) return { success: false, error: finished.error };
    const ride = finished?.ok ? finished.fields : null;
    if (ride) {
      if (!plateGiven) return { success: false, error: "Select the lorry." };
      const same = (await getDocs(query(collection(db, "bookings"), where("customerPhone", "==", phone)))).docs
        .map((d) => mapFirestoreBooking(d.id, d.data()))
        .find(
          (b) =>
            b.status !== "cancelled" &&
            b.date === ride.date &&
            b.startTime === ride.startTime &&
            normalizeVehicleKey(b.assignedPlate) === normalizeVehicleKey(plateGiven)
        );
      if (same) return { success: false, error: `This ride is already entered as ${same.id}.` };
      input = { ...input, ...ride };
    }
    const initialStatus: BookingStatusValue = input.status || "pending";
    const resolvedInputDriverName = cleanRiderName(input.assignedDriverName);
    const resolvedInputDriverPhone = String(input.assignedDriverPhone || "").trim();
    const resolvedInputDriverId = String(input.assignedDriverId || "").trim();

    let cleanStartTime = String(input.startTime || "").trim();
    let cleanEndTime = String(input.endTime || "").trim();
    const rawDates = input.dates && input.dates.length > 0 ? input.dates : [date];
    const rawEndDate = input.endDate || (rawDates.length > 1 ? rawDates[rawDates.length - 1] : date);
    let resolvedDates: string[] = rawDates;
    let resolvedDaysNeeded: number = Number(input.daysNeeded) || rawDates.length || 1;

    // When creating an already-scheduled / manual Individual booking (time provided or approved/assigned status),
    // require a valid time duration, mandatory Rider, and zero schedule overlap for Lorry or Rider.
    const requiresScheduleValidation =
      bookingType !== "live_lorry" &&
      (Boolean(cleanStartTime || cleanEndTime) ||
        ["accepted", "booked", "assigned", "in_transit"].includes(initialStatus));

    if (requiresScheduleValidation) {
      // Saved as pending, the end time can be added later; until then the day is held
      const endUnknown = initialStatus === "pending" && !cleanEndTime;
      const scheduleCheck = validateScheduleTimeAndDates(
        date,
        cleanStartTime,
        rawEndDate,
        endUnknown ? assumedEndTime(cleanStartTime, "") : cleanEndTime,
        rawDates
      );
      if (!scheduleCheck.valid) {
        return { success: false, error: scheduleCheck.error };
      }
      cleanStartTime = scheduleCheck.startTime;
      cleanEndTime = endUnknown ? "" : scheduleCheck.endTime;
      resolvedDates = scheduleCheck.dates;
      resolvedDaysNeeded = scheduleCheck.daysCount;

      if (
        !hasAssignedRider({
          assignedDriverId: resolvedInputDriverId,
          assignedDriverName: resolvedInputDriverName,
          assignedDriverPhone: resolvedInputDriverPhone,
        })
      ) {
        return {
          success: false,
          error: "A Rider must be assigned to this booking.",
        };
      }

      const openBookings = ride ? [] : await loadOpenBookings();

      const conflict = findBookingScheduleConflict(
        {
          excludeBookingId: accepting?.id,
          date: scheduleCheck.startDate,
          dates: scheduleCheck.dates,
          startTime: scheduleCheck.startTime,
          endTime: scheduleCheck.endTime,
          assignedPlate: input.assignedPlate?.trim(),
          assignedLorryId: input.assignedLorryId?.trim(),
          assignedDriverId: resolvedInputDriverId,
          assignedDriverName: resolvedInputDriverName,
          assignedDriverPhone: resolvedInputDriverPhone,
          bookingType,
        },
        openBookings
      );

      if (conflict.hasConflict) {
        return {
          success: false,
          error: conflict.message || "Schedule conflict detected for this lorry or rider.",
        };
      }
    }

    const effectivePlateInput = (input.assignedPlate || "").trim().toUpperCase();
    const outsideOwnerForCreate = effectivePlateInput ? await findOutsideOwnerByPlate(effectivePlateInput) : null;
    let finalAssignedDriverId = resolvedInputDriverId;
    let finalAssignedDriverName = resolvedInputDriverName;
    let finalAssignedDriverPhone = resolvedInputDriverPhone;

    if (outsideOwnerForCreate) {
      finalAssignedDriverId = outsideOwnerForCreate.driverId || outsideOwnerForCreate.id;
      finalAssignedDriverName = outsideOwnerForCreate.name;
      finalAssignedDriverPhone = outsideOwnerForCreate.phone;
    } else if (effectivePlateInput) {
      const matchedL = await findFlaggedOutsideVehicle(effectivePlateInput);
      if (matchedL) {
        finalAssignedDriverId = matchedL.driverId || "";
        finalAssignedDriverName = matchedL.driverName || "";
        finalAssignedDriverPhone = matchedL.driverPhone || "";
      }
    }

    // A live booking on a lorry that is already on a trip joins it as a shared load
    let shared: Awaited<ReturnType<typeof sharedLoadLink>> = null;
    if (bookingType === "live_lorry" && effectivePlateInput) {
      if (!isAdmin && !(await lorryHasSpace(effectivePlateInput))) {
        return { success: false, error: "This lorry has no free cargo space right now. Please choose another lorry." };
      }
      shared = await sharedLoadLink(effectivePlateInput);
    }

    // Positions chosen in the form are kept; typed text is geocoded now
    const [pickupPoint, dropoffPoint] = await Promise.all([
      pointFor(pickup, input.pickupLat, input.pickupLng, input.pickupPinned),
      pointFor(destination, input.deliveryLat, input.deliveryLng, input.dropoffPinned),
    ]);

    // 2. Atomic store creation in server memory + file persistence
    const booking = await createBookingInStore({
      customerName,
      customerPhone: phone,
      pickupCity: pickup,
      deliveryCity: destination,
      pickupLat: pickupPoint?.lat,
      pickupLng: pickupPoint?.lng,
      pickupPinned: Boolean(pickupPoint?.exact),
      deliveryLat: dropoffPoint?.lat,
      deliveryLng: dropoffPoint?.lng,
      dropoffLat: dropoffPoint?.lat,
      dropoffLng: dropoffPoint?.lng,
      dropoffPinned: Boolean(dropoffPoint?.exact),
      customerIdNumber: input.customerIdNumber?.trim(),
      distanceKm: input.distanceKm !== undefined && !Number.isNaN(Number(input.distanceKm)) ? Number(input.distanceKm) : undefined,
      tripDirection: tripDirectionOf(input.tripDirection),
      date,
      dates: resolvedDates,
      startTime: cleanStartTime || undefined,
      endTime: cleanEndTime || undefined,
      vehicleType,
      packageDetails,
      assignedPlate: input.assignedPlate?.trim(),
      assignedLorryId: input.assignedLorryId?.trim(),
      assignedDriverId: finalAssignedDriverId || undefined,
      assignedDriverName: finalAssignedDriverName || undefined,
      assignedDriverPhone: finalAssignedDriverPhone || undefined,
      bookingType,
      ...(shared || {}),
      cargoNature: input.cargoNature?.trim(),
      daysNeeded: resolvedDaysNeeded,
      cargoWeight: input.cargoWeight?.trim() || input.weight?.trim(),
      ...helperFields(input),
      estimatedHours:
        input.estimatedHours !== undefined && Number(input.estimatedHours) > 0
          ? Number(input.estimatedHours)
          : undefined,
      extraKmRate:
        input.extraKmRate !== undefined && Number(input.extraKmRate) > 0
          ? Number(input.extraKmRate)
          : undefined,
      extraHourRate:
        input.extraHourRate !== undefined && Number(input.extraHourRate) > 0
          ? Number(input.extraHourRate)
          : undefined,
      baseQuotedAmount: input.quotedAmount,
      ...ride?.record,
      status: initialStatus,
      quotedAmount: input.quotedAmount,
      quotedAt: input.quotedAmount !== undefined ? Date.now() : undefined,
      quoteNote: input.quoteNote,
      paymentMethod: input.paymentMethod,
      paymentBankUsed: input.paymentBankUsed,
      advanceAmount: input.advanceAmount,
      pendingAmount: input.pendingAmount,
      finalPaymentMethod: input.finalPaymentMethod,
      finalPaymentBankUsed: input.finalPaymentBankUsed,
      finalPaymentAt: input.finalPaymentAt,
      paymentSlipStatus: input.paymentSlipStatus,
      paymentApprovedAt: input.paymentApprovedAt,
      source: !isAdmin || accepting ? "website" : undefined,
    }, accepting ? { id: accepting.id, createdAt: accepting.createdAt } : undefined);

    // 3. Synchronized authoritative cloud Firestore persistence with deterministic ID
    try {
      let resolvedDriverMeta: {
        driverId?: string;
        driverName?: string;
        driverPhone?: string;
        resolvedPlate?: string;
        resolvedLorryId?: string;
      } = {};
      if (
        (booking.assignedLorryId || booking.assignedPlate) &&
        (!isAdmin ||
          booking.bookingType === "live_lorry" ||
          (booking.status === "assigned" && !resolvedInputDriverName))
      ) {
        resolvedDriverMeta = await resolveDriverMetadataForDispatch(
          booking.assignedLorryId,
          booking.assignedPlate
        );
      }

      const createdVehicle = await bookingVehicle(
        input.assignedPlate?.trim() || resolvedDriverMeta.resolvedPlate,
        input.assignedLorryId?.trim() || resolvedDriverMeta.resolvedLorryId
      );
      const bookingPayload: Record<string, any> = {
        ...(createdVehicle ? vehicleFieldsFor(createdVehicle, { vehicleType }) : {}),
        id: booking.id,
        trackingId: booking.id,
        customerName,
        customerPhone: booking.customerPhone,
        phone: booking.customerPhone,
        pickupCity: pickup,
        pickup,
        deliveryCity: destination,
        destination,
        ...coordinateFields(pickupPoint, dropoffPoint),
        date: booking.date,
        dates: booking.dates || (input.dates && input.dates.length > 0 ? input.dates : [date]),
        startTime: cleanStartTime || "",
        endTime: cleanEndTime || "",
        vehicleType,
        packageDetails,
        notes: packageDetails,
        assignedPlate: input.assignedPlate?.trim() || resolvedDriverMeta.resolvedPlate || "",
        assignedLorryId: input.assignedLorryId?.trim() || resolvedDriverMeta.resolvedLorryId || "",
        assignedDriverId: finalAssignedDriverId || resolvedDriverMeta.driverId || "",
        assignedDriverName: finalAssignedDriverName || resolvedDriverMeta.driverName || "",
        assignedDriverPhone: finalAssignedDriverPhone || resolvedDriverMeta.driverPhone || "",
        bookingType: booking.bookingType,
        source: booking.source,
        ...(shared || {}),
        cargoNature: booking.cargoNature || "",
        daysNeeded: booking.daysNeeded || 1,
        cargoWeight: booking.cargoWeight || "",
        ...helperFields(booking),
        status: booking.status,
        paymentSlipStatus: booking.paymentSlipStatus || "none",
        customerIdNumber: booking.customerIdNumber || "",
        distanceKm: booking.distanceKm ?? null,
        tripDirection: tripDirectionOf(booking.tripDirection),
        createdAt: booking.createdAt,
        updatedAt: booking.updatedAt,
        ...ride?.record,
      };
      if (booking.quotedAmount !== undefined) bookingPayload.quotedAmount = booking.quotedAmount;
      if (booking.quotedAt !== undefined) bookingPayload.quotedAt = booking.quotedAt;
      if (booking.baseQuotedAmount !== undefined) bookingPayload.baseQuotedAmount = booking.baseQuotedAmount;
      if (booking.estimatedHours !== undefined) bookingPayload.estimatedHours = booking.estimatedHours;
      if (booking.extraKmRate !== undefined) bookingPayload.extraKmRate = booking.extraKmRate;
      if (booking.extraHourRate !== undefined) bookingPayload.extraHourRate = booking.extraHourRate;
      if (booking.quoteNote) bookingPayload.quoteNote = booking.quoteNote;
      if (booking.paymentMethod) bookingPayload.paymentMethod = booking.paymentMethod;
      if (booking.paymentBankUsed) bookingPayload.paymentBankUsed = booking.paymentBankUsed;
      if (booking.advanceAmount !== undefined) bookingPayload.advanceAmount = booking.advanceAmount;
      if (booking.pendingAmount !== undefined) bookingPayload.pendingAmount = booking.pendingAmount;
      if (booking.finalPaymentMethod) bookingPayload.finalPaymentMethod = booking.finalPaymentMethod;
      if (booking.finalPaymentBankUsed) bookingPayload.finalPaymentBankUsed = booking.finalPaymentBankUsed;
      if (booking.finalPaymentAt) bookingPayload.finalPaymentAt = booking.finalPaymentAt;
      if (booking.paymentApprovedAt) bookingPayload.paymentApprovedAt = booking.paymentApprovedAt;
      if (resolvedDriverMeta.driverName || resolvedDriverMeta.driverPhone) {
        booking.assignedDriverName = resolvedDriverMeta.driverName || booking.assignedDriverName;
        booking.assignedDriverPhone = resolvedDriverMeta.driverPhone || booking.assignedDriverPhone;
        await upsertBookingInStore(booking);
      }
      await setDoc(doc(db, "bookings", booking.id), bookingPayload);

      if (ride) await settleCommissionSafely(booking.id);

      // Ensure customer is persisted in Firestore users collection as well as local store
      const isGenericCustName =
        !customerName ||
        customerName === "Customer" ||
        customerName === "Valued Customer" ||
        customerName.startsWith("Customer (");
      const custPhoneNorm = normalizePhoneNumber(booking.customerPhone || phone);
      if (custPhoneNorm) {
        const custId = getCanonicalCustomerId(custPhoneNorm);
        const nowTs = Date.now();
        await setDoc(
          doc(db, "users", custId),
          {
            uid: custId,
            phone: custPhoneNorm,
            ...(!isGenericCustName ? { name: customerName } : {}),
            ...(pickup ? { city: pickup } : {}),
            role: "customer",
            lastLoginAt: nowTs,
          },
          { merge: true }
        );
      }

      // Notify the rider when a booking is created already confirmed and assigned
      if (
        (booking.assignedLorryId || booking.assignedPlate || resolvedDriverMeta.resolvedLorryId) &&
        ["accepted", "assigned", "booked"].includes(booking.status)
      ) {
        await syncBookingDispatchDoc(booking, booking.status, {
          driverId: resolvedDriverMeta.driverId,
          driverName: resolvedDriverMeta.driverName,
          driverPhone: resolvedDriverMeta.driverPhone,
          lorryId: booking.assignedLorryId || resolvedDriverMeta.resolvedLorryId,
          plate: booking.assignedPlate || resolvedDriverMeta.resolvedPlate,
        });
      }
    } catch (cloudErr) {
      console.warn("Firestore booking sync notice:", cloudErr);
    }

    // 4. Cache revalidation across relevant routes
    try {
      revalidatePath("/book-vehicle");
      revalidatePath("/login");
      revalidatePath("/admin");
      revalidatePath("/");
    } catch {
      // Revalidation is best-effort in tests/edge
    }

    return {
      success: true,
      data: {
        id: booking.id,
        trackingId: booking.id,
        // A visitor learns the driver only after signing in to their own booking
        booking: isAdmin
          ? booking
          : {
              ...withoutOtherBookings(booking),
              assignedDriverId: "",
              assignedDriverName: "",
              assignedDriverPhone: "",
            },
      },
      message: "Booking confirmed successfully.",
    };
  } catch (err: unknown) {
    console.error("createBookingAction unexpected error:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to process booking.",
    };
  }
}

/**
 * Server Action to instantly track a booking by Tracking ID or Phone Number.
 */
export async function trackBookingAction(
  searchQuery: string
): Promise<ActionResult<StoredBooking[]>> {
  const auth = await authorize("admin", "customer");
  if (!auth.ok) return auth.denied;
  try {
    const q = searchQuery?.trim();
    if (!q) {
      return { success: true, data: [] };
    }

    let matches: StoredBooking[];
    if (/^STO?-/i.test(q)) {
      const one = await loadBooking(q.toUpperCase());
      matches = one ? [one] : [];
    } else if (q.replace(/\D/g, "").length >= 9) {
      matches = await loadBookings(where("customerPhone", "==", normalizePhoneNumber(q)));
    } else {
      matches = await loadBookings(where("assignedPlate", "==", q.toUpperCase()), limit(50));
    }

    if (auth.session.role === "customer") {
      const own = (b: { customerPhone?: string }) => phonesMatch(b.customerPhone, auth.session.customerPhone);
      const found: any = matches;
      if (Array.isArray(found) ? !found.every(own) : found && !own(found)) return FORBIDDEN;
      matches = (Array.isArray(found) ? found.map(withoutOtherBookings) : found && withoutOtherBookings(found)) as typeof matches;
    }
    return { success: true, data: matches,
    };
  } catch (err: unknown) {
    console.error("trackBookingAction error:", err);
    return {
      success: false,
      error: "Error retrieving booking records.",
    };
  }
}

/**
 * Server Action to fetch all bookings associated with a customer phone.
 */
export async function getCustomerBookingsAction(
  customerPhone: string
): Promise<ActionResult<StoredBooking[]>> {
  const auth = await authorize("admin", "customer");
  if (!auth.ok) return auth.denied;
  if (auth.session.role === "customer") customerPhone = auth.session.customerPhone;
  try {
    const phone = customerPhone?.trim();
    if (!phone) {
      return { success: true, data: [] };
    }

    const bookings = await loadBookings(where("customerPhone", "==", normalizePhoneNumber(phone)));
    return {
      success: true,
      data: auth.session.role === "customer" ? bookings.map(withoutOtherBookings) : bookings,
    };
  } catch (err: unknown) {
    console.error("getCustomerBookingsAction error:", err);
    return {
      success: false,
      error: "Error retrieving customer bookings.",
    };
  }
}

/**
 * Server Action: why the office cancelled or deleted this customer's bookings.
 */
export async function getMyBookingNoticesAction(
  customerPhone?: string
): Promise<ActionResult<BookingNotice[]>> {
  const auth = await authorize("admin", "customer");
  if (!auth.ok) return auth.denied;
  try {
    // Customers can only ever see their own
    const phone = auth.session.role === "customer" ? auth.session.customerPhone : customerPhone || "";
    return { success: true, data: await listCustomerNotices(phone) };
  } catch (err) {
    console.error("getMyBookingNoticesAction error:", err);
    return { success: false, error: "Could not load booking notices." };
  }
}

/**
 * Server Action to retrieve all bookings (for dispatch / admin).
 */
export async function getAllBookingsAction(
  /** Cursor: createdAt of the oldest booking already loaded. */
  before?: number
): Promise<ActionResult<StoredBooking[]>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    const bookings = await loadBookings(
      ...(before ? [where("createdAt", "<", before)] : []),
      orderBy("createdAt", "desc"),
      limit(PAGE_SIZE)
    );
    return {
      success: true,
      data: bookings,
    };
  } catch (err: unknown) {
    console.error("getAllBookingsAction error:", err);
    return {
      success: false,
      error: "Error retrieving all bookings.",
    };
  }
}

export interface BookedDateDetail {
  bookingId: string;
  customerName: string;
  customerPhone: string;
  pickupCity: string;
  deliveryCity: string;
  cargoNature?: string;
  daysNeeded?: number | string;
  packageDetails?: string;
  date: string;
  vehicleType: string;
  status: string;
  assignedPlate?: string;
}

export interface LorryBookedDatesResult {
  bookedDates: string[];
  bookingsByDate: Record<string, BookedDateDetail>;
}

/**
 * Server Action to retrieve booked dates for a specific lorry.
 * Used by the individual vehicle booking calendar to highlight reserved dates in RED
 * and provide rich click-to-view booking details.
 */
export async function getLorryBookedDatesAction(
  lorryIdentifier: string
): Promise<ActionResult<LorryBookedDatesResult>> {
  // The details include customer names and phone numbers
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    const clean = lorryIdentifier?.trim().toUpperCase();
    const cleanPlateNorm = normalizePlate(lorryIdentifier);
    if (!clean && !cleanPlateNorm) {
      return { success: true, data: { bookedDates: [], bookingsByDate: {} } };
    }

    // This vehicle's bookings only, by plate or by lorry ID
    const [byPlate, byId] = await Promise.all([
      loadBookings(where("assignedPlate", "==", clean)),
      loadBookings(where("assignedLorryId", "==", lorryIdentifier.trim())),
    ]);
    const all = Array.from(new Map([...byPlate, ...byId].map((b) => [b.id, b])).values());
    const bookingsByDate: Record<string, BookedDateDetail> = {};
    const bookedDates: string[] = [];

    all.forEach((b) => {
      // Live online bookings are for immediate runs on the road and do NOT lock calendar dates for future rentals
      if (b.bookingType === "live_lorry") return;

      const plateMatch = Boolean(
        cleanPlateNorm &&
        b.assignedPlate &&
        normalizePlate(b.assignedPlate) === cleanPlateNorm
      );
      const idMatch = Boolean(
        clean &&
        b.assignedLorryId &&
        b.assignedLorryId.trim().toUpperCase() === clean
      );
      // Confirmed & Accepted bookings lock the date on the calendar
      const isConfirmed = ["accepted", "assigned", "in_transit", "delivered", "booked"].includes(b.status);

      if ((plateMatch || idMatch) && isConfirmed) {
        const rawDates = Array.isArray(b.dates) && b.dates.length > 0 ? b.dates : (b.date ? [b.date] : []);
        rawDates.forEach((d) => {
          if (d) {
            bookedDates.push(d);
            bookingsByDate[d] = {
              bookingId: b.id,
              customerName: b.customerName,
              customerPhone: b.customerPhone,
              pickupCity: b.pickupCity,
              deliveryCity: b.deliveryCity,
              cargoNature: b.cargoNature || b.packageDetails,
              daysNeeded: rawDates.length || b.daysNeeded || 1,
              packageDetails: b.packageDetails,
              date: d,
              vehicleType: b.vehicleType,
              status: b.status,
              assignedPlate: b.assignedPlate,
            };
          }
        });
      }
    });

    return {
      success: true,
      data: {
        bookedDates: Array.from(new Set(bookedDates)),
        bookingsByDate,
      },
    };
  } catch (err: unknown) {
    console.error("getLorryBookedDatesAction error:", err);
    return {
      success: false,
      error: "Error retrieving lorry booked dates.",
    };
  }
}

/**
 * Server Action to update booking status and driver assignments.
 */
export async function updateBookingStatusAction(
  id: string,
  status: BookingStatusValue,
  assignment?: {
    assignedLorryId?: string;
    assignedDriverId?: string;
    assignedDriverName?: string;
    assignedDriverPhone?: string;
    assignedPlate?: string;
    date?: string;
    dates?: string[];
    endDate?: string;
    daysNeeded?: number | string;
    startTime?: string;
    endTime?: string;
    distanceKm?: number;
    customerIdNumber?: string;
    cancelReason?: string;
  },
  paymentMeta?: {
    quotedAmount?: number;
    quotedAt?: number;
    quoteNote?: string;
    paymentMethod?: BookingPaymentMethod;
    paymentBankUsed?: string;
    advanceAmount?: number;
    pendingAmount?: number;
    finalPaymentMethod?: BookingPaymentMethod;
    finalPaymentBankUsed?: string;
    finalPaymentAt?: number;
    paymentSlipId?: string;
    paymentSlipName?: string;
    paymentSlipType?: string;
    paymentSlipSize?: number;
    paymentSlipUploadedAt?: number;
    paymentSlipStatus?: PaymentSlipStatus;
    paymentRejectReason?: string;
    paymentApprovedAt?: number;
    paymentSlipDeletedAt?: number;
  }
): Promise<ActionResult<StoredBooking>> {
  const auth = await authorize("admin", "driver");
  if (!auth.ok) return auth.denied;
  if (auth.session.role === "driver") {
    // A driver may only move their own trip forward, never touch money or assignment
    const allowed = ["in_transit", "delivered"].includes(status) && !assignment && !paymentMeta;
    if (!allowed || !(await driverOwnsBooking(auth.session, id))) return FORBIDDEN;
  }
  try {
    if (!id) {
      return { success: false, error: "Booking ID is required." };
    }

    const sanitizedAssignment = assignment
      ? {
        ...assignment,
        assignedDriverId: assignment.assignedDriverId?.trim() || undefined,
        assignedDriverName: isRealDriverName(assignment.assignedDriverName) || undefined,
        assignedDriverPhone: assignment.assignedDriverPhone?.trim() || undefined,
        date: assignment.date?.trim() || undefined,
        dates: Array.isArray(assignment.dates) && assignment.dates.length > 0 ? assignment.dates : undefined,
        endDate: assignment.endDate?.trim() || undefined,
        daysNeeded: assignment.daysNeeded !== undefined ? Number(assignment.daysNeeded) || assignment.daysNeeded : undefined,
        startTime: assignment.startTime?.trim() || undefined,
        endTime: assignment.endTime?.trim() || undefined,
        distanceKm: assignment.distanceKm !== undefined && !Number.isNaN(Number(assignment.distanceKm)) ? Number(assignment.distanceKm) : undefined,
        customerIdNumber: assignment.customerIdNumber?.trim() || undefined,
      }
      : undefined;

    // Fetch existing booking state (local store + Firestore) to validate time-slot & rider constraints before mutating
    const [openBookings, target] = await Promise.all([loadOpenBookings(), loadBooking(id)]);
    const combinedMap = new Map<string, StoredBooking>(openBookings.map((b) => [b.id, b]));
    if (target) combinedMap.set(id, target);

    const existingBooking = combinedMap.get(id);
    status = statusAfterUpdate(existingBooking, status);
    const isIndividual = (existingBooking?.bookingType || "individual_vehicle") !== "live_lorry";

    if (isIndividual && status !== "cancelled" && status !== "delivered") {
      const mergedDate =
        sanitizedAssignment?.date ||
        (sanitizedAssignment?.dates && sanitizedAssignment.dates[0]) ||
        existingBooking?.date ||
        "";
      const mergedDates =
        sanitizedAssignment?.dates ||
        (sanitizedAssignment?.date ? [sanitizedAssignment.date] : existingBooking?.dates) ||
        (mergedDate ? [mergedDate] : []);
      const mergedEndDate =
        sanitizedAssignment?.endDate ||
        (mergedDates.length > 1 ? mergedDates[mergedDates.length - 1] : mergedDate);
      const mergedStartTime = sanitizedAssignment?.startTime || existingBooking?.startTime || "";
      const mergedEndTime = sanitizedAssignment?.endTime || existingBooking?.endTime || "";
      const mergedPlate = sanitizedAssignment?.assignedPlate || existingBooking?.assignedPlate || "";
      const mergedLorryId = sanitizedAssignment?.assignedLorryId || existingBooking?.assignedLorryId || "";
      const mergedDriverId = sanitizedAssignment?.assignedDriverId || existingBooking?.assignedDriverId || "";
      const mergedDriverName =
        sanitizedAssignment?.assignedDriverName || isRealDriverName(existingBooking?.assignedDriverName);
      const mergedDriverPhone =
        sanitizedAssignment?.assignedDriverPhone || existingBooking?.assignedDriverPhone || "";

      const schedulingActive =
        Boolean(sanitizedAssignment?.startTime || sanitizedAssignment?.endTime) ||
        Boolean(mergedStartTime || mergedEndTime) ||
        ["accepted", "booked", "assigned", "in_transit"].includes(status);

      if (schedulingActive) {
        const scheduleCheck = validateScheduleTimeAndDates(
          mergedDate,
          mergedStartTime,
          mergedEndDate,
          mergedEndTime,
          mergedDates
        );
        if (!scheduleCheck.valid) {
          return { success: false, error: scheduleCheck.error };
        }
        if (sanitizedAssignment) {
          sanitizedAssignment.date = scheduleCheck.startDate;
          sanitizedAssignment.dates = scheduleCheck.dates;
          sanitizedAssignment.startTime = scheduleCheck.startTime;
          sanitizedAssignment.endTime = scheduleCheck.endTime;
          sanitizedAssignment.daysNeeded = scheduleCheck.daysCount;
        }

        if (
          !hasAssignedRider({
            assignedDriverId: mergedDriverId,
            assignedDriverName: mergedDriverName,
            assignedDriverPhone: mergedDriverPhone,
          })
        ) {
          return {
            success: false,
            error: "A Rider must be assigned to this booking.",
          };
        }

        const conflict = findBookingScheduleConflict(
          {
            excludeBookingId: id,
            date: scheduleCheck.startDate,
            dates: scheduleCheck.dates,
            startTime: scheduleCheck.startTime,
            endTime: scheduleCheck.endTime,
            assignedPlate: mergedPlate,
            assignedLorryId: mergedLorryId,
            assignedDriverId: mergedDriverId,
            assignedDriverName: mergedDriverName,
            assignedDriverPhone: mergedDriverPhone,
            bookingType: existingBooking?.bookingType || "individual_vehicle",
          },
          Array.from(combinedMap.values())
        );

        if (conflict.hasConflict) {
          return {
            success: false,
            error: conflict.message || "Schedule conflict detected for this lorry or rider.",
          };
        }
      }
    }

    const cancelReason = (assignment?.cancelReason || "").trim();
    const isNewCancellation = status === "cancelled" && existingBooking?.status !== "cancelled";
    if (isNewCancellation && cancelReason.length < 3) {
      return { success: false, error: "A cancellation reason is required." };
    }

    // An owner who marked themselves unavailable cannot be newly assigned.
    // Checked before any write. Wallet balance never blocks a hire.
    const newPlate = (sanitizedAssignment?.assignedPlate || "").trim();
    const isNewAssignment =
      newPlate && normalizePlate(newPlate) !== normalizePlate(existingBooking?.assignedPlate);
    if (isNewAssignment && ["accepted", "assigned", "booked"].includes(status)) {
      const target = await findOutsideOwnerByPlate(newPlate);
      if (target && target.isAvailable === false) {
        return {
          success: false,
          error: `Vehicle ${target.plateNumber} is currently marked Unavailable by the owner.`,
        };
      }
    }

    // Starting a trip by hand follows the same one-primary rule as the Driver App
    let startPlan: { role: "primary" | "return"; parentBookingId: string } | null = null;
    if (status === "in_transit" && existingBooking && !isActiveTrip(existingBooking)) {
      try {
        startPlan = await planTrip({
          ...existingBooking,
          assignedPlate: newPlate || existingBooking.assignedPlate,
          assignedDriverId: sanitizedAssignment?.assignedDriverId || existingBooking.assignedDriverId,
        });
      } catch (e) {
        if (e instanceof TripError) return { success: false, error: e.message };
        throw e;
      }
    }

    if (isNewCancellation && existingBooking) {
      await recordReversal(existingBooking, cancelReason);
    } else if (existingBooking?.status === "cancelled" && status !== "cancelled") {
      await Promise.all([voidReversals(id), clearCancellation(id)]);
    }

    // What the booking will look like, used to resolve the driver before the single write
    const planned = existingBooking
      ? ({
        ...existingBooking,
        ...Object.fromEntries(Object.entries(sanitizedAssignment || {}).filter(([, v]) => v !== undefined && v !== "")),
        status,
      } as StoredBooking)
      : null;

    // Enrich missing driver metadata from fleet registry / drivers ONLY when explicitly assigning driver
    // (or dispatching a live_lorry booking) — never prematurely during individual payment approval
    let enrichedDriverMeta: {
      driverId?: string;
      driverName?: string;
      driverPhone?: string;
      resolvedPlate?: string;
      resolvedLorryId?: string;
    } = {};
    const shouldEnrichDriver =
      ["assigned", "in_transit"].includes(status) ||
      (status === "accepted" && planned?.bookingType === "live_lorry");

    if (shouldEnrichDriver) {
      enrichedDriverMeta = await resolveDriverMetadataForDispatch(
        sanitizedAssignment?.assignedLorryId || planned?.assignedLorryId,
        sanitizedAssignment?.assignedPlate || planned?.assignedPlate
      );
    }

    const existingValidDriver = isRealDriverName(planned?.assignedDriverName);
    const effectiveAssignment = shouldEnrichDriver
      ? {
        ...(sanitizedAssignment || {}),
        ...(enrichedDriverMeta.resolvedLorryId && !(sanitizedAssignment?.assignedLorryId || planned?.assignedLorryId)
          ? { assignedLorryId: enrichedDriverMeta.resolvedLorryId }
          : {}),
        ...(enrichedDriverMeta.resolvedPlate && !(sanitizedAssignment?.assignedPlate || planned?.assignedPlate)
          ? { assignedPlate: enrichedDriverMeta.resolvedPlate }
          : {}),
        ...(enrichedDriverMeta.driverName && !(sanitizedAssignment?.assignedDriverName || existingValidDriver)
          ? { assignedDriverName: enrichedDriverMeta.driverName }
          : {}),
        ...(enrichedDriverMeta.driverPhone && !(sanitizedAssignment?.assignedDriverPhone || planned?.assignedDriverPhone)
          ? { assignedDriverPhone: enrichedDriverMeta.driverPhone }
          : {}),
      }
      : sanitizedAssignment || {};

    // Outside Lorry handling: if vehicle is an outside lorry, enforce registered owner as driver
    const effectivePlate = (
      effectiveAssignment.assignedPlate ||
      sanitizedAssignment?.assignedPlate ||
      planned?.assignedPlate ||
      ""
    ).trim().toUpperCase();
    const outsideOwner = effectivePlate ? await findOutsideOwnerByPlate(effectivePlate) : null;
    if (outsideOwner) {
      effectiveAssignment.assignedDriverId = outsideOwner.driverId || outsideOwner.id;
      effectiveAssignment.assignedDriverName = outsideOwner.name;
      effectiveAssignment.assignedDriverPhone = outsideOwner.phone;
      effectiveAssignment.assignedPlate = outsideOwner.plateNumber;
    } else if (effectivePlate) {
      const matchedL = await findFlaggedOutsideVehicle(effectivePlate);
      if (matchedL) {
        effectiveAssignment.assignedDriverId = matchedL.driverId || "";
        effectiveAssignment.assignedDriverName = matchedL.driverName || "";
        effectiveAssignment.assignedDriverPhone = matchedL.driverPhone || "";
        effectiveAssignment.assignedPlate = matchedL.plate;
      }
    }

    let updatedLocal = await updateBookingStatusInStore(
      id,
      status,
      Object.keys(effectiveAssignment).length > 0 ? effectiveAssignment : undefined,
      paymentMeta
    );

    // A record saved only under its tracking ID is copied to its proper document
    if (!updatedLocal) {
      try {
        const legacy = await getDocs(query(collection(db, "bookings"), where("trackingId", "==", id)));
        if (!legacy.empty) {
          updatedLocal = await upsertBookingInStore(
            mapFirestoreBooking(id, {
              ...legacy.docs[0].data(),
              ...effectiveAssignment,
              ...(paymentMeta || {}),
              status,
              updatedAt: Date.now(),
            })
          );
        }
      } catch {
        // fallback handled below
      }
    }

    // Authoritative awaited Firestore update (merge by doc ID + normalize any legacy trackingId doc)
    let firestoreOk = false;
    let dispatchSync: Promise<void> = Promise.resolve();
    try {
      const updateFields: Record<string, any> = {
        id,
        trackingId: id,
        status,
        updatedAt: Date.now(),
      };
      if (effectiveAssignment.assignedLorryId !== undefined && effectiveAssignment.assignedLorryId !== "") {
        updateFields.assignedLorryId = effectiveAssignment.assignedLorryId;
      }
      if ("assignedDriverId" in effectiveAssignment && effectiveAssignment.assignedDriverId) {
        updateFields.assignedDriverId = effectiveAssignment.assignedDriverId;
      }
      const finalDriverName = isRealDriverName(effectiveAssignment.assignedDriverName);
      if (finalDriverName) {
        updateFields.assignedDriverName = finalDriverName;
      }
      if (effectiveAssignment.assignedDriverPhone !== undefined && effectiveAssignment.assignedDriverPhone !== "") {
        updateFields.assignedDriverPhone = effectiveAssignment.assignedDriverPhone;
      }
      if (effectiveAssignment.assignedPlate !== undefined && effectiveAssignment.assignedPlate !== "") {
        updateFields.assignedPlate = effectiveAssignment.assignedPlate;
      }
      if ("date" in effectiveAssignment && effectiveAssignment.date) {
        updateFields.date = effectiveAssignment.date;
        updateFields.dates =
          "dates" in effectiveAssignment && Array.isArray(effectiveAssignment.dates) && effectiveAssignment.dates.length > 0
            ? effectiveAssignment.dates
            : [effectiveAssignment.date];
      } else if ("dates" in effectiveAssignment && Array.isArray(effectiveAssignment.dates) && effectiveAssignment.dates.length > 0) {
        updateFields.dates = effectiveAssignment.dates;
        updateFields.date = effectiveAssignment.dates[0];
      }
      if ("daysNeeded" in effectiveAssignment && effectiveAssignment.daysNeeded !== undefined) {
        updateFields.daysNeeded = effectiveAssignment.daysNeeded;
      }
      if ("startTime" in effectiveAssignment && effectiveAssignment.startTime) {
        updateFields.startTime = effectiveAssignment.startTime;
      }
      if ("endTime" in effectiveAssignment && effectiveAssignment.endTime) {
        updateFields.endTime = effectiveAssignment.endTime;
      }
      if ("distanceKm" in effectiveAssignment && effectiveAssignment.distanceKm !== undefined) {
        updateFields.distanceKm = effectiveAssignment.distanceKm;
      }
      if ("customerIdNumber" in effectiveAssignment && effectiveAssignment.customerIdNumber) {
        updateFields.customerIdNumber = effectiveAssignment.customerIdNumber;
      }

      if (paymentMeta) {
        if (paymentMeta.quotedAmount !== undefined) updateFields.quotedAmount = paymentMeta.quotedAmount;
        if (paymentMeta.quotedAt !== undefined) updateFields.quotedAt = paymentMeta.quotedAt;
        if (paymentMeta.quoteNote !== undefined) updateFields.quoteNote = paymentMeta.quoteNote;
        if (paymentMeta.paymentMethod !== undefined) updateFields.paymentMethod = paymentMeta.paymentMethod;
        if (paymentMeta.paymentBankUsed !== undefined) updateFields.paymentBankUsed = paymentMeta.paymentBankUsed;
        if (paymentMeta.advanceAmount !== undefined) updateFields.advanceAmount = paymentMeta.advanceAmount;
        if (paymentMeta.pendingAmount !== undefined) updateFields.pendingAmount = paymentMeta.pendingAmount;
        if (paymentMeta.finalPaymentMethod !== undefined) updateFields.finalPaymentMethod = paymentMeta.finalPaymentMethod;
        if (paymentMeta.finalPaymentBankUsed !== undefined) updateFields.finalPaymentBankUsed = paymentMeta.finalPaymentBankUsed;
        if (paymentMeta.finalPaymentAt !== undefined) updateFields.finalPaymentAt = paymentMeta.finalPaymentAt;
        if (paymentMeta.paymentSlipId !== undefined) updateFields.paymentSlipId = paymentMeta.paymentSlipId;
        if (paymentMeta.paymentSlipName !== undefined) updateFields.paymentSlipName = paymentMeta.paymentSlipName;
        if (paymentMeta.paymentSlipType !== undefined) updateFields.paymentSlipType = paymentMeta.paymentSlipType;
        if (paymentMeta.paymentSlipSize !== undefined) updateFields.paymentSlipSize = paymentMeta.paymentSlipSize;
        if (paymentMeta.paymentSlipUploadedAt !== undefined) updateFields.paymentSlipUploadedAt = paymentMeta.paymentSlipUploadedAt;
        if (paymentMeta.paymentSlipStatus !== undefined) updateFields.paymentSlipStatus = paymentMeta.paymentSlipStatus;
        if (paymentMeta.paymentRejectReason !== undefined) updateFields.paymentRejectReason = paymentMeta.paymentRejectReason;
        if (paymentMeta.paymentApprovedAt !== undefined) updateFields.paymentApprovedAt = paymentMeta.paymentApprovedAt;
        if (paymentMeta.paymentSlipDeletedAt !== undefined) updateFields.paymentSlipDeletedAt = paymentMeta.paymentSlipDeletedAt;
      }

      if (effectivePlate) updateFields.externalOwnerId = outsideOwner?.id || "";

      // The lorry chosen for this booking, independent of the rider's own
      if (effectiveAssignment.assignedPlate) {
        const chosen = await bookingVehicle(effectiveAssignment.assignedPlate, effectiveAssignment.assignedLorryId);
        if (chosen) Object.assign(updateFields, vehicleFieldsFor(chosen, existingBooking));
      }

      if (
        isNewAssignment &&
        existingBooking?.bookingType === "live_lorry" &&
        !isActiveTrip(existingBooking) &&
        !["delivered", "completed", "cancelled"].includes(status)
      ) {
        const link = (await sharedLoadLink(effectivePlate, id)) || {
          bookingCategory: "",
          primaryBookingNumber: "",
          parentBookingId: "",
        };
        Object.assign(updateFields, link);
        if (updatedLocal) updatedLocal = { ...updatedLocal, ...link };
      }

      if (startPlan) {
        updateFields.tripRole = startPlan.role;
        updateFields.parentBookingId = startPlan.parentBookingId;
        updateFields.rideStartedAt = Date.now();
        updateFields.rideEndedAt = 0;
        // Started by the office: the driver continues from the Loaded step
        updateFields.driverTripStatus = "accepted";
        updateFields.acceptedAt = Date.now();
      }
      if (["delivered", "completed"].includes(status) && !existingBooking?.rideEndedAt) {
        updateFields.rideEndedAt = Date.now();
      }
      const docRef = doc(db, "bookings", id);
      await setDoc(docRef, updateFields, { merge: true });
      firestoreOk = true;

      const slipId = updatedLocal?.paymentSlipId;
      const review = paymentMeta?.paymentSlipStatus;
      await Promise.all([
        // Mirror the review result on the slip; it may already have been deleted
        slipId && review && ["approved", "rejected"].includes(review)
          ? setDoc(doc(db, "payment_slips", slipId), { status: review, updatedAt: Date.now() }, { merge: true })
            .catch(() => { })
          : null,
        // Clean/sync any legacy doc created with random ID that holds trackingId == id
        getDocs(query(collection(db, "bookings"), where("trackingId", "==", id))).then((legacy) =>
          Promise.all(
            legacy.docs.filter((d) => d.id !== id).map((d) => updateDoc(doc(db, "bookings", d.id), updateFields))
          )
        ),
      ]);

      if (updatedLocal) {
        dispatchSync = syncBookingDispatchDoc(updatedLocal, status, {
          driverId: enrichedDriverMeta.driverId,
          driverName: finalDriverName || enrichedDriverMeta.driverName || isRealDriverName(updatedLocal.assignedDriverName),
          driverPhone: effectiveAssignment.assignedDriverPhone || enrichedDriverMeta.driverPhone || updatedLocal.assignedDriverPhone,
          lorryId: effectiveAssignment.assignedLorryId || updatedLocal.assignedLorryId,
          plate: effectiveAssignment.assignedPlate || updatedLocal.assignedPlate,
        }).catch((e) => console.warn("Dispatch sync warning:", e));
      }
    } catch (e) {
      console.warn("Firestore updateBookingStatusAction warning:", e);
    }

    if (!updatedLocal && !firestoreOk) {
      return { success: false, error: "Booking record not found." };
    }

    if (isNewCancellation) {
      await Promise.all([
        setDoc(doc(db, "bookings", id), { cancelReason, cancelledAt: Date.now() }, { merge: true }),
        recordCancellation("cancelled", id, existingBooking, cancelReason),
      ]);
    }

    // Independent follow-ups run together
    await Promise.all([
      dispatchSync,
      firestoreOk ? settleCommissionSafely(id) : null,
      firestoreOk ? refreshTripsSafely(existingBooking?.assignedPlate, effectiveAssignment.assignedPlate) : null,
    ]);

    const resultBooking: StoredBooking = updatedLocal || {
      id,
      customerName: "Customer",
      customerPhone: "",
      pickupCity: "",
      deliveryCity: "",
      date: todayYmd(),
      vehicleType: "Lorry",
      status,
      ...effectiveAssignment,
      ...(paymentMeta || {}),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    try {
      revalidatePath("/book-vehicle");
      revalidatePath("/login");
      revalidatePath("/manage");
      revalidatePath("/admin");
    } catch {
      // Ignored
    }

    return {
      success: true,
      data: resultBooking,
    };
  } catch (err: unknown) {
    console.error("updateBookingStatusAction error:", err);
    return {
      success: false,
      error: "Failed to update booking status.",
    };
  }
}

/**
 * Server Action to edit booking details (Date, Time, Distance KM, Locations, Quoted Amount, Rider, Vehicle, Cargo).
 * For outside lorries, permanently enforces driver assignment to registered owner.
 */
export async function editBookingAction(
  id: string,
  updates: {
    date?: string;
    dates?: string[];
    startTime?: string;
    endTime?: string;
    customerName?: string;
    customerPhone?: string;
    customerIdNumber?: string;
    /** The price before extra charges. The total and the balance are worked out from it here. */
    bookingPrice?: number;
    paidAmount?: number;
    paymentMethod?: BookingPaymentMethod;
    paymentBankUsed?: string;
    finalPaymentMethod?: BookingPaymentMethod;
    finalPaymentBankUsed?: string;
    rideStartedAt?: number;
    rideEndedAt?: number;
    distanceKm?: number;
    estimatedHours?: number;
    extraKmRate?: number;
    extraHourRate?: number;
    extraKm?: number;
    extraHours?: number;
    extraChargeNote?: string;
    packageDetails?: string;
    tripDirection?: TripDirection;
    pickupCity?: string;
    deliveryCity?: string;
    pickupLat?: number;
    pickupLng?: number;
    pickupPinned?: boolean;
    deliveryLat?: number;
    deliveryLng?: number;
    dropoffPinned?: boolean;
    cargoNature?: string;
    cargoWeight?: string;
    helpersNeeded?: boolean;
    helpersCount?: string | number;
    assignedPlate?: string;
    assignedLorryId?: string;
    assignedDriverId?: string;
    assignedDriverName?: string;
    assignedDriverPhone?: string;
  }
): Promise<ActionResult<StoredBooking>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    const cleanId = (id || "").trim();
    if (!cleanId) return { success: false, error: "Booking ID is required." };

    const targetPlate = (updates.assignedPlate || "").trim().toUpperCase();
    const [before, outsideEmp] = await Promise.all([
      getStoredBooking(cleanId),
      targetPlate ? findOutsideOwnerByPlate(targetPlate) : Promise.resolve(null),
    ]);
    if (!before) return { success: false, error: "Booking not found." };
    const finished = ["delivered", "completed"].includes(before.status);

    if (updates.customerName !== undefined && !updates.customerName.trim()) {
      return { success: false, error: "Customer name is required." };
    }
    const phone = updates.customerPhone !== undefined ? normalizePhoneNumber(updates.customerPhone) : undefined;
    if (phone !== undefined && phone.length < 9) return { success: false, error: "Enter a valid customer phone number." };
    const startedAt = updates.rideStartedAt ?? before.rideStartedAt ?? 0;
    const endedAt = updates.rideEndedAt ?? before.rideEndedAt ?? 0;
    if (startedAt && endedAt && endedAt < startedAt) {
      return { success: false, error: "The ride cannot end before it starts." };
    }

    // Resolve outside vehicle driver lock
    if (outsideEmp) {
      updates.assignedDriverId = outsideEmp.driverId || outsideEmp.id;
      updates.assignedDriverName = outsideEmp.name;
      updates.assignedDriverPhone = outsideEmp.phone;
    } else if (targetPlate) {
      const matchedL = await findFlaggedOutsideVehicle(targetPlate);
      if (matchedL) {
        updates.assignedDriverId = matchedL.driverId || "";
        updates.assignedDriverName = matchedL.driverName || "";
        updates.assignedDriverPhone = matchedL.driverPhone || "";
      }
    }

    const changes: Record<string, any> = {
      ...Object.fromEntries(Object.entries(updates).filter(([, v]) => v !== undefined)),
      updatedAt: Date.now(),
    };
    const { bookingPrice, paidAmount } = updates;
    for (const key of ["bookingPrice", "paidAmount", ...(finished ? [] : ["extraKm", "extraHours", "extraChargeNote", "rideStartedAt", "rideEndedAt"])]) {
      delete changes[key];
    }
    if (updates.customerName !== undefined) changes.customerName = updates.customerName.trim();
    // Older records also keep the phone and the notes under these names
    if (phone) Object.assign(changes, { customerPhone: phone, phone });
    if (updates.packageDetails !== undefined) changes.notes = updates.packageDetails;
    if (changes.tripDirection !== undefined) changes.tripDirection = tripDirectionOf(changes.tripDirection);
    if (updates.helpersNeeded !== undefined || updates.helpersCount !== undefined) {
      Object.assign(
        changes,
        helperFields({
          helpersNeeded: updates.helpersNeeded ?? before.helpersNeeded,
          helpersCount: updates.helpersCount ?? before.helpersCount,
        })
      );
    }
    // Positions are saved only after checking; a renamed place drops its old one
    for (const key of Object.keys(coordinateFields(null, null))) delete changes[key];
    const [movedPickup, movedDropoff] = await Promise.all([
      editedPoint("pickup", before, {
        text: updates.pickupCity, lat: updates.pickupLat, lng: updates.pickupLng, pinned: updates.pickupPinned,
      }),
      editedPoint("dropoff", before, {
        text: updates.deliveryCity, lat: updates.deliveryLat, lng: updates.deliveryLng, pinned: updates.dropoffPinned,
      }),
    ]);
    if (movedPickup !== undefined) Object.assign(changes, pickupFields(movedPickup));
    if (movedDropoff !== undefined) Object.assign(changes, dropoffFields(movedDropoff));
    const driverChanged = Boolean(
      (changes.assignedDriverId && changes.assignedDriverId !== before.assignedDriverId) ||
      (targetPlate && normalizePlate(targetPlate) !== normalizePlate(before.assignedPlate))
    );
    if (targetPlate && (outsideEmp || before.externalOwnerId)) changes.externalOwnerId = outsideEmp?.id || "";
    if (bookingPrice !== undefined && (finished || bookingPrice > 0)) {
      const fare = stopRideTotals(
        { ...before, quotedAmount: bookingPrice, extraChargeAmount: 0 },
        finished ? { ...before, ...updates } : before
      );
      const external = Boolean(changes.externalOwnerId ?? before.externalOwnerId);
      const paid = external ? 0 : Math.max(0, Math.round((Number(paidAmount) || 0) * 100) / 100);
      if (paid > fare.total) {
        return { success: false, error: `Paid amount is more than the total price of Rs. ${fare.total.toLocaleString()}.` };
      }
      Object.assign(changes, { quotedAmount: fare.total, baseQuotedAmount: fare.base });
      const payment = external ? {} : paymentAfterEdit(before, fare.total, paid);
      Object.assign(changes, payment);
      if (finished) {
        // Correcting other details leaves the booking under Paid or Pending as it was
        if (Object.keys(payment).length || external !== Boolean(before.externalOwnerId)) {
          changes.status = external || (fare.total > 0 && paid >= fare.total) ? "completed" : "delivered";
        }
        // A corrected distance replaces the one the driver recorded
        if ((updates.distanceKm ?? before.distanceKm ?? 0) !== (before.distanceKm ?? 0) || fare.extraKm !== (before.extraKm ?? 0)) {
          changes.actualDistanceKm = 0;
        }
        Object.assign(changes, {
          extraKm: fare.extraKm,
          extraHours: fare.extraHours,
          extraKmCharge: fare.extraKmCharge,
          extraHourCharge: fare.extraHourCharge,
          extraChargeAmount: fare.extraCharge,
        });
      }
    }
    if (targetPlate) {
      const chosen = await bookingVehicle(targetPlate, updates.assignedLorryId);
      if (chosen) Object.assign(changes, vehicleFieldsFor(chosen, before));
    }

    if (
      targetPlate &&
      normalizePlate(targetPlate) !== normalizePlate(before.assignedPlate) &&
      before.bookingType === "live_lorry" &&
      !isActiveTrip(before) &&
      !["delivered", "completed", "cancelled"].includes(before.status)
    ) {
      Object.assign(
        changes,
        (await sharedLoadLink(targetPlate, cleanId)) || {
          bookingCategory: "",
          primaryBookingNumber: "",
          parentBookingId: "",
        }
      );
    }

    const next = { ...before, ...mapFirestoreBooking(cleanId, { ...before, ...changes }) };
    const clash = await findClash(driverChanged ? { ...next, driverTripStatus: undefined } : next);
    if (clash) return { success: false, error: clash };

    await setDoc(doc(db, "bookings", cleanId), changes, { merge: true });
    const updated = next;

    await Promise.all([
      // The driver's job shows the new route, vehicle, driver and fare at once
      syncBookingDispatchDoc(updated, updated.status)
        // A finished job is not rewritten above, but its trip type can still be corrected
        .then(() => (changes.tripDirection ? copyTripDirectionToDispatch(cleanId, changes.tripDirection) : undefined))
        .catch((e) => console.warn("Dispatch sync warning:", e)),
      // A changed fare or vehicle posts the commission difference
      settleCommissionSafely(cleanId),
      driverChanged ? refreshTripsSafely(before.assignedPlate, updated.assignedPlate) : null,
    ]);

    try {
      revalidatePath("/admin");
      revalidatePath("/login");
      revalidatePath("/manage");
    } catch { }

    return {
      success: true,
      data: updated,
    };
  } catch (err: unknown) {
    console.error("editBookingAction error:", err);
    return { success: false, error: "Failed to edit booking details." };
  }
}

/** Who would drive this booking, checked against the current records. */
async function resolveJob(
  current: StoredBooking
): Promise<{ error: string } | { booking: StoredBooking; driverId: string; plate: string }> {
  const plate = (current.assignedPlate || "").trim().toUpperCase();
  const owner = plate ? await findOutsideOwnerByPlate(plate) : null;
  let driverId = String(owner?.driverId || owner?.id || current.assignedDriverId || "").trim();
  if (!driverId && plate) {
    driverId = String((await resolveDriverMetadataForDispatch(current.assignedLorryId, plate)).driverId || "");
  }
  if (!driverId || !plate) return { error: "Assign a rider and vehicle first." };
  const driver = await ensureDriverRecord(driverId);
  if (!driver) return { error: "The assigned rider no longer exists. Assign another rider." };
  if (driver.active === false) return { error: `Rider ${driverId} is inactive. Assign another rider.` };
  return { booking: { ...current, assignedDriverId: driverId, assignedPlate: plate }, driverId, plate };
}

/**
 * The reason this booking would double-book its rider or vehicle, if any. Checks
 * other scheduled bookings and trips on the road for an overlapping time window.
 */
async function findClash(booking: StoredBooking): Promise<string> {
  if (booking.bookingType === "live_lorry") return "";
  if (!booking.startTime || !booking.endTime) return "";
  if (["cancelled", "delivered", "completed"].includes(booking.status)) return "";
  // A rider who declined no longer occupies the slot; the lorry still does
  const declined = booking.driverTripStatus === "declined";
  const conflict = findBookingScheduleConflict(
    {
      ...booking,
      ...(declined ? { assignedDriverId: "", assignedDriverName: "", assignedDriverPhone: "" } : {}),
      excludeBookingId: booking.id,
    },
    await loadOpenBookings()
  );
  return conflict.hasConflict ? conflict.message || "This rider or vehicle is already booked for that time." : "";
}

/**
 * Server Action: Start Ride manually.
 * The office accepts the job on the driver's behalf through the same workflow as
 * the Driver App, so the booking, dispatch, trip locks and live map agree.
 */
export async function startRideAction(bookingId: string): Promise<ActionResult<StoredBooking>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    const cleanId = (bookingId || "").trim();
    if (!cleanId) return { success: false, error: "Booking ID required." };

    const raw = await getStoredBooking(cleanId);
    if (!raw) return { success: false, error: "Booking not found." };
    if (["cancelled", "delivered", "completed"].includes(raw.status)) {
      return { success: false, error: `This booking is already ${raw.status}.` };
    }
    const current = { ...raw, ...mapFirestoreBooking(cleanId, raw) };
    if (!isActiveTrip(current) && !["accepted", "assigned", "booked"].includes(current.status)) {
      return { success: false, error: "Approve the booking before starting the ride." };
    }

    const job = await resolveJob(current);
    if ("error" in job) return { success: false, error: job.error };
    const { booking, driverId, plate } = job;
    await planTrip(booking);

    const running = isActiveTrip(booking);
    await syncBookingDispatchDoc(booking, running ? "in_transit" : "assigned", { driverId, plate }, { ring: !running });
    let patch: Record<string, any> = {};
    if (!running) {
      patch = (await performTripAction(`dispatch-${cleanId}`, "accept", { driverId })).bookingPatch;
    } else {
      await refreshTripsSafely(plate);
    }

    try {
      revalidatePath("/admin");
      revalidatePath("/login");
      revalidatePath("/manage");
    } catch { }

    return { success: true, data: { ...booking, ...patch } };
  } catch (err: unknown) {
    if (err instanceof TripError) return { success: false, error: err.message };
    console.error("startRideAction error:", err);
    const code = (err as { code?: unknown })?.code;
    const msg = err instanceof Error ? err.message : String(err || "");
    if (code === 8 || /resource_exhausted|quota exceeded/i.test(msg)) {
      return { success: false, error: "Database daily quota reached. Please try again shortly." };
    }
    if (code === 14 || /unavailable|deadline|timeout/i.test(msg)) {
      return { success: false, error: "Database temporarily unavailable. Please retry." };
    }
    return { success: false, error: "Failed to start ride." };
  }
}

export interface StopTripExtraCharges {
  extraKm?: number;
  extraHours?: number;
  extraKmRate?: number;
  extraHourRate?: number;
  extraChargeNote?: string;
}

/**
 * Server Action: Stop / Complete Trip manually, with optional extra hour/km charges.
 * Calculation:
 *   baseTotal  = the current fare, less extras already added (see lib/stop-ride)
 *   newTotal   = baseTotal + (extraKm * extraKmRate) + (extraHours * extraHourRate)
 *   newBalance = max(0, newTotal - alreadyPaid)
 * Routes automatically:
 * - If balance > 0 -> status: "delivered" (Completed -> Pending)
 * - If balance === 0 -> status: "completed" (Completed -> Paid)
 */
export async function endRideAction(
  bookingId: string,
  extra?: StopTripExtraCharges
): Promise<ActionResult<{ booking: StoredBooking; isPaymentPending: boolean }>> {
  const auth = await authorize("admin", "driver");
  if (!auth.ok) return auth.denied;
  if (auth.session.role === "driver" && !(await driverOwnsBooking(auth.session, bookingId))) return FORBIDDEN;
  try {
    const cleanId = (bookingId || "").trim();
    if (!cleanId) return { success: false, error: "Booking ID required." };

    let booking = (await getStoredBooking(cleanId)) || undefined;
    if (!booking) {
      const snap = await getDoc(doc(db, "bookings", cleanId));
      if (snap.exists()) booking = mapFirestoreBooking(snap.id, snap.data());
    }
    if (!booking) return { success: false, error: "Booking not found." };

    if (["cancelled", "delivered", "completed"].includes(booking.status)) {
      return { success: false, error: `This booking is already ${booking.status}.` };
    }
    if (!isActiveTrip(booking) && !(Number(booking.rideStartedAt) > 0 && !booking.rideEndedAt)) {
      return { success: false, error: "Start the ride before stopping it." };
    }

    const {
      extraKm, extraHours, extraKmRate, extraHourRate, extraKmCharge, extraHourCharge,
      extraCharge: extraChargeAmount, base: baseQuotedAmount, paid: alreadyPaid, total: newTotal, balance: newBalance,
    } = stopRideTotals(booking, {
      ...extra,
      extraKmRate: extra?.extraKmRate ?? booking.extraKmRate,
      extraHourRate: extra?.extraHourRate ?? booking.extraHourRate,
    });
    const extraChargeNote = String(extra?.extraChargeNote ?? booking.extraChargeNote ?? "").trim();
    const hasExtraUpdate = extraChargeAmount > 0 || extraKm > 0 || extraHours > 0 || Boolean(extraChargeNote);

    const isPending =
      newBalance > 0 ||
      (newTotal <= 0 &&
        (booking.paymentSlipStatus === "cash_pending" ||
          booking.paymentSlipStatus === "pending_review" ||
          booking.status === "payment_submitted" ||
          booking.status === "awaiting_payment" ||
          booking.status === "pending"));

    const ownerCollects = Boolean(await findOutsideOwnerByPlate(booking.assignedPlate || ""));
    const targetStatus: BookingStatusValue = isPending && !ownerCollects ? "delivered" : "completed";
    const now = Date.now();

    const extraPatch: Record<string, any> = {};
    if (hasExtraUpdate) {
      extraPatch.baseQuotedAmount = baseQuotedAmount;
      extraPatch.extraKmRate = extraKmRate;
      extraPatch.extraHourRate = extraHourRate;
      extraPatch.extraKm = extraKm;
      extraPatch.extraHours = extraHours;
      extraPatch.extraKmCharge = extraKmCharge;
      extraPatch.extraHourCharge = extraHourCharge;
      extraPatch.extraChargeAmount = extraChargeAmount;
      extraPatch.extraChargeNote = extraChargeNote;
      extraPatch.quotedAmount = newTotal;
      extraPatch.pendingAmount = newBalance;
      extraPatch.advanceAmount = alreadyPaid;
      if (newBalance > 0) {
        // Clear finalPaymentAt so ledger.ts counts only alreadyPaid and treats newBalance as outstanding
        extraPatch.finalPaymentAt = 0;
        if (booking.paymentSlipStatus === "approved" || booking.paymentSlipStatus === "manual_approved") {
          extraPatch.paymentSlipStatus = "cash_pending";
        }
      }
    }

    const updated = await updateBookingInStore(cleanId, {
      status: targetStatus,
      rideEndedAt: now,
      driverTripStatus: "completed",
      ...extraPatch,
    });

    const targetLorry = updated?.assignedLorryId || updated?.assignedPlate;
    if (targetLorry) {
      await updateLorryStatusInStore(targetLorry, "empty");
    }

    try {
      await updateDoc(doc(db, "bookings", cleanId), {
        status: targetStatus,
        rideEndedAt: now,
        driverTripStatus: "completed",
        ...extraPatch,
        updatedAt: now,
      });
      await closeDispatchesForBooking(cleanId, targetStatus);
      await settleCommissionSafely(cleanId);
      await refreshTripsSafely(booking.assignedPlate);
    } catch (e) {
      console.warn("Firestore endRideAction notice:", e);
    }

    try {
      revalidatePath("/admin");
      revalidatePath("/login");
      revalidatePath("/manage");
    } catch { }

    return {
      success: true,
      data: {
        booking: updated || { ...booking, status: targetStatus, rideEndedAt: now, ...extraPatch },
        isPaymentPending: isPending,
      },
    };
  } catch (err: unknown) {
    console.error("endRideAction error:", err);
    return { success: false, error: "Failed to end ride." };
  }
}

/**
 * Server Action: Driver accepts or declines an assigned booking.
 */
export async function driverAcceptBookingAction(
  bookingId: string,
  accept: boolean
): Promise<ActionResult<StoredBooking>> {
  const auth = await authorize("admin", "driver");
  if (!auth.ok) return auth.denied;
  if (auth.session.role === "driver" && !(await driverOwnsBooking(auth.session, bookingId))) return FORBIDDEN;
  try {
    const cleanId = (bookingId || "").trim();
    const dispatchId = `dispatch-${cleanId}`;
    const dispatch = (await getDoc(doc(db, "dispatches", dispatchId))).data();
    if (!dispatch?.driverId) {
      return { success: false, error: "No job has been dispatched to a driver for this booking yet." };
    }
    const result = await performTripAction(dispatchId, accept ? "accept" : "decline", {
      driverId: String(dispatch.driverId),
    });
    const updated = await updateBookingInStore(cleanId, result.bookingPatch);
    try {
      revalidatePath("/admin");
      revalidatePath("/login");
      revalidatePath("/manage");
    } catch { }
    return { success: true, data: updated || ({} as StoredBooking) };
  } catch (err: unknown) {
    return { success: false, error: err instanceof TripError ? err.message : "Failed to update trip status." };
  }
}

/**
 * Server Action: Driver updates route waypoints (up to 3) and actual distance KM.
 * Live-updates the booking record in server-store and Firestore.
 */
export async function driverUpdateTripRouteAction(
  bookingId: string,
  waypoints: Array<{ name: string; lat: number; lng: number }>,
  actualDistanceKm: number
): Promise<ActionResult<StoredBooking>> {
  const auth = await authorize("admin", "driver");
  if (!auth.ok) return auth.denied;
  if (auth.session.role === "driver" && !(await driverOwnsBooking(auth.session, bookingId))) return FORBIDDEN;
  try {
    const cleanId = (bookingId || "").trim();
    const updated = await updateBookingInStore(cleanId, {
      waypoints,
      actualDistanceKm: Number(actualDistanceKm),
    });
    try {
      await updateDoc(doc(db, "bookings", cleanId), {
        waypoints,
        actualDistanceKm: Number(actualDistanceKm),
        updatedAt: Date.now(),
      });
    } catch (e) {
      console.warn("Firestore driverUpdateTripRouteAction notice:", e);
    }
    try {
      revalidatePath("/admin");
      revalidatePath("/login");
      revalidatePath("/manage");
    } catch { }
    return { success: true, data: updated || ({} as StoredBooking) };
  } catch (err: unknown) {
    return { success: false, error: "Failed to update route waypoints." };
  }
}

/**
 * Server Action: Fetch bookings assigned to a driver by driverId, phone, or plate.
 */
export async function getDriverAssignedBookingsAction(
  driverIdOrPlate: string
): Promise<ActionResult<StoredBooking[]>> {
  const auth = await authorize("admin", "driver");
  if (!auth.ok) return auth.denied;
  // Drivers can only ever ask for their own jobs
  if (auth.session.role === "driver") driverIdOrPlate = auth.session.driverId;
  try {
    const clean = (driverIdOrPlate || "").trim().toLowerCase();
    if (!clean) return { success: true, data: [] };

    // A Driver ID is matched exactly; a plate number is stored in capitals
    const key = driverIdOrPlate.trim();
    const [byDriver, byPlate] = await Promise.all([
      loadBookings(where("assignedDriverId", "==", key), orderBy("createdAt", "desc"), limit(100)),
      loadBookings(where("assignedPlate", "==", key.toUpperCase()), orderBy("createdAt", "desc"), limit(100)),
    ]);
    const matched = Array.from(new Map([...byDriver, ...byPlate].map((b) => [b.id, b])).values());

    matched.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return { success: true, data: matched };
  } catch (err: unknown) {
    return { success: false, error: "Failed to fetch driver bookings." };
  }
}

/**
 * Server Action to delete a booking with a mandatory reason.
 * The deletion reason and booking details are saved as a Complaint record
 * in Firestore and local store, before removing the booking and dispatch records.
 */
export async function deleteBookingAction(
  id: string,
  reason: string,
  requesterPhone?: string,
  deletedBy?: string
): Promise<ActionResult<{ deletedId: string; complaintId: string }>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    const cleanId = (id || "").trim();
    if (!cleanId) {
      return { success: false, error: "Booking ID is required." };
    }
    const cleanReason = (reason || "").trim();
    if (cleanReason.length < 3) {
      return {
        success: false,
        error: "Booking එක delete කිරීම සඳහා හේතුවක් (Reason) ඇතුළත් කිරීම අනිවාර්ය වේ.",
      };
    }

    // 1. Fetch booking details to record in complaints before deleting
    // An old copy may be stored under another document ID, with this ID in a field
    const copies = await Promise.all(
      ["id", "trackingId"].map((field) => getDocs(query(collection(db, "bookings"), where(field, "==", cleanId))))
    );
    const bookingDocs = new Map(copies.flatMap((s) => s.docs).map((d) => [d.id, d]));
    const firstCopy = [...bookingDocs.values()][0];
    const targetBooking =
      (await getStoredBooking(cleanId)) ||
      (firstCopy ? { ...mapFirestoreBooking(firstCopy.id, firstCopy.data()), id: cleanId } : undefined);

    // 2. If the audit record cannot be saved, the booking is not deleted
    const complaintId = await recordCancellation(
      "deleted",
      cleanId,
      { ...targetBooking, customerPhone: targetBooking?.customerPhone || requesterPhone || "" },
      cleanReason,
      deletedBy || "Admin"
    );

    if (targetBooking) {
      // Money already received and commission already charged are reversed on record
      await Promise.all([
        recordReversal(targetBooking, cleanReason),
        syncHireCommission(cleanId, "cancelled"),
      ]);
    }

    // Remove the booking and every copy of it. If one cannot be removed, the deletion fails
    await Promise.all([...new Set([cleanId, ...bookingDocs.keys()])].map((docId) => deleteDoc(doc(db, "bookings", docId))));
    try {
      const dispatches = await getDocs(query(collection(db, "dispatches"), where("bookingId", "==", cleanId)));
      const ids = new Set([`dispatch-${cleanId}`, ...dispatches.docs.map((d) => d.id)]);
      await Promise.all([...ids].map((docId) => deleteDoc(doc(db, "dispatches", docId))));
    } catch (e) {
      console.warn("Firestore delete dispatches warning:", e);
    }

    await refreshTripsSafely(targetBooking?.assignedPlate);

    // 6. Revalidate pages
    try {
      revalidatePath("/admin");
      revalidatePath("/login");
      revalidatePath("/book-vehicle");
      revalidatePath("/manage");
    } catch {
      // Ignored
    }

    return {
      success: true,
      data: { deletedId: cleanId, complaintId },
    };
  } catch (err: unknown) {
    console.error("deleteBookingAction error:", err);
    return {
      success: false,
      error: "Failed to delete booking.",
    };
  }
}

/**
 * Server Action to fetch all recorded complaints and cancellation reasons.
 */
export async function getAllComplaintsAction(): Promise<ActionResult<StoredComplaint[]>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    const localComplaints = await getAllStoredComplaints();
    const map = new Map<string, StoredComplaint>();
    localComplaints.forEach((c) => map.set(c.id, c));

    try {
      const snap = await getDocs(query(collection(db, "complaints"), orderBy("deletedAt", "desc"), limit(300)));
      snap.docs.forEach((d) => {
        const data = d.data() as StoredComplaint;
        map.set(d.id, {
          ...data,
          id: d.id,
          deletedAt: Number(data.deletedAt) || Date.now(),
        });
      });
    } catch (e) {
      console.warn("Firestore fetch complaints warning:", e);
    }

    const list = Array.from(map.values()).sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0));
    return { success: true, data: list };
  } catch (err: unknown) {
    console.error("getAllComplaintsAction error:", err);
    return {
      success: false,
      error: "Failed to fetch complaints.",
    };
  }
}

/** Commission problems are logged, never allowed to undo a saved booking change. */
async function settleCommissionSafely(bookingId: string, statusOverride?: "cancelled"): Promise<void> {
  try {
    await syncHireCommission(bookingId, statusOverride);
  } catch (e) {
    console.error(`Commission sync failed for booking ${bookingId}:`, e);
  }
}

async function refreshTripsSafely(...plates: Array<string | undefined>): Promise<void> {
  for (const plate of new Set(plates.filter(Boolean))) {
    try {
      await refreshVehicleTripState(plate);
    } catch (e) {
      console.error(`Live trip state refresh failed for ${plate}:`, e);
    }
  }
}

/** Visitors may request a booking, but never set its status, price or payment. */
function publicBookingInput(input: BookingActionInput): BookingActionInput {
  const {
    onlineBookingId, direct,
    status, quotedAmount, quoteNote, paymentMethod, paymentBankUsed, advanceAmount, pendingAmount,
    finalPaymentMethod, finalPaymentBankUsed, finalPaymentAt, paymentSlipStatus, paymentApprovedAt,
    startTime, endTime, distanceKm,
    // The server works out the driver from the chosen vehicle
    assignedDriverId, assignedDriverName, assignedDriverPhone,
    ...request
  } = input;
  return request;
}
