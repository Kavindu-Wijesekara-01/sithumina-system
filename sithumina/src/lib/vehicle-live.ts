/**
 * Live vehicle selection, exclusive claiming, and offline release on the server.
 * Company riders can pick any registered company lorry to go live, and a lorry
 * can only be live (or on an active trip) under one rider at a time.
 */
import {
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
} from "@/lib/fs-server";
import { findOutsideOwnerByPlate } from "@/lib/outside-owners";
import { forgetLiveLorries, publicFleet } from "@/lib/public-fleet";
import { findVehicleDocs, isOutsideRecord, lorryDocId, plateKey } from "@/lib/vehicle-docs";

const MINUTE = 60 * 1000;
const LIVE_FOR_MS = 30 * MINUTE;
const STAND_FOR_MS = 12 * 60 * MINUTE;

export class LiveVehicleError extends Error {
  status: number;
  constructor(message: string, status = 409) {
    super(message);
    this.status = status;
  }
}

export interface DriverVehicleOption {
  id: string;
  plate: string;
  vehicleType: string;
  baseCity: string;
  isOutsideLorry: boolean;
  inUseByOther: boolean;
  myActive: boolean;
  activeDriverName?: string;
}

/** Everything that says a lorry is on the live map. */
export const OFFLINE_FIELDS = {
  isLive: false,
  isOnline: false,
  liveMode: "",
  parkedTown: "",
  availabilityMode: "gps",
  speedKmH: 0,
  beatAt: 0,
};

const millis = (v: unknown): number => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (v && typeof (v as { toMillis?: () => number }).toMillis === "function") {
    return (v as { toMillis: () => number }).toMillis();
  }
  const sec = Number((v as { seconds?: unknown })?.seconds);
  return Number.isFinite(sec) ? sec * 1000 : 0;
};

export function isFreshLiveDoc(data: Record<string, any> | undefined, now = Date.now()): boolean {
  if (!data || data.isLive !== true) return false;
  const at = millis(data.beatAt) || millis(data.updatedAt);
  const ttl = data.liveMode === "standby" ? STAND_FOR_MS : LIVE_FOR_MS;
  return Boolean(at && now - at < ttl);
}

/**
 * Remove this driver's lorries from the live map: one plate, or all of them
 * (optionally preserving `exceptPlate` when switching lorries).
 * Company lorries clear `driverId` so another rider can claim them immediately.
 */
export async function takeDriverOffline(
  driverId: string,
  plate?: string,
  options: { exceptPlate?: string } = {}
): Promise<number> {
  const id = String(driverId || "").trim();
  if (!id) return 0;
  const wanted = plate ? plateKey(plate) : "";
  const except = options.exceptPlate ? plateKey(options.exceptPlate) : "";
  const [mirror, live] = await Promise.all([
    getDocs(query(collection(db, "lorries"), where("driverId", "==", id))),
    getDocs(query(collection(db, "lorries_live"), where("driverId", "==", id))),
  ]);
  const matches = (data: Record<string, unknown>, docId: string) => {
    const k = plateKey(data.plate) || plateKey(docId.replace(/^lorry-/i, ""));
    if (except && k === except) return false;
    return !wanted || k === wanted || plateKey(docId) === wanted;
  };

  let cleared = 0;
  const now = Date.now();
  for (const d of mirror.docs) {
    const data = d.data();
    if (!matches(data, d.id)) continue;
    const releaseCompany = !isOutsideRecord(data)
      ? { rider: "Unassigned", driverName: "", driverId: "", driverPhone: "" }
      : {};
    await setDoc(
      doc(db, "lorries", d.id),
      { ...OFFLINE_FIELDS, ...releaseCompany, status: "empty", updatedAt: now },
      { merge: true }
    );
    cleared++;
  }
  for (const d of live.docs) {
    if (!matches(d.data(), d.id)) continue;
    await deleteDoc(doc(db, "lorries_live", d.id));
    cleared++;
  }
  if (cleared > 0) forgetLiveLorries();
  return cleared;
}

/**
 * Atomically lock a lorry to `driverId` before going live so two riders cannot
 * stream or go live with the same lorry at the same time.
 */
export async function claimLiveVehicle(
  driverId: string,
  plateInput: string,
  mode: "gps" | "standby" | "trip" = "gps"
): Promise<{ plate: string; lorryId: string }> {
  const id = String(driverId || "").trim();
  const plate = String(plateInput || "").trim().toUpperCase();
  const key = plateKey(plate);
  if (!id || !key || plate.includes("/")) {
    throw new LiveVehicleError("Select a valid lorry number.", 400);
  }

  const lorryId = lorryDocId(plate);
  const liveKey = key.toLowerCase();

  const [driverSnap, ownerSnap, plateOwner, registry] = await Promise.all([
    getDoc(doc(db, "drivers", id)),
    getDoc(doc(db, "outside_employees", id)),
    findOutsideOwnerByPlate(plate),
    findVehicleDocs("lorries_registry", plate),
  ]);
  if (!driverSnap.exists()) throw new LiveVehicleError("Driver account not found.", 404);
  const driver = driverSnap.data();
  if (driver.active === false) throw new LiveVehicleError("This rider account is inactive.", 403);

  const isOutsideDriver = Boolean(driver.isOutsideDriver || ownerSnap.exists());
  if (isOutsideDriver) {
    const ownPlate = String(ownerSnap.data()?.plateNumber || driver.plate || "").trim();
    if (plateKey(ownPlate) !== key) {
      throw new LiveVehicleError("Outside vehicle owners can only go live with their own registered lorry.", 403);
    }
  } else {
    if (plateOwner || registry.some((v) => isOutsideRecord(v.data))) {
      throw new LiveVehicleError(`Vehicle ${plate} belongs to an outside owner.`, 403);
    }
    if (registry.length === 0) {
      throw new LiveVehicleError(`Vehicle ${plate} is not registered in Fleet Lorries.`, 404);
    }
  }

  const vehicleType = String(registry[0]?.data?.vehicleType || driver.vehicleType || "Lorry Fleet").trim();
  const driverName = String(driver.name || "").trim();
  const driverPhone = String(driver.phone || "").trim();

  await runTransaction(db, async (tx) => {
    const lockRef = doc(db, "driver_trip_locks", `plate_${key}`);
    const liveRef = doc(db, "lorries_live", liveKey);
    const liveLorryRef = doc(db, "lorries_live", lorryId);
    const lorryRef = doc(db, "lorries", lorryId);

    const [lockSnap, liveSnap, liveLorrySnap, lorrySnap] = await Promise.all([
      tx.get(lockRef),
      tx.get(liveRef),
      tx.get(liveLorryRef),
      tx.get(lorryRef),
    ]);

    const lockData = lockSnap.data();
    const lockBookingIds = Array.isArray(lockData?.bookingIds) ? (lockData.bookingIds as string[]) : [];
    if (lockBookingIds.length > 0) {
      let tripHolder = String(lockData?.driverId || "").trim();
      if (!tripHolder) {
        const bSnap = await tx.get(doc(db, "bookings", lockBookingIds[0]));
        tripHolder = String(bSnap.data()?.assignedDriverId || "").trim();
      }
      if (tripHolder && tripHolder !== id) {
        throw new LiveVehicleError(
          `Lorry ${plate} is currently on an active trip with another rider (${tripHolder}). Select a different lorry.`,
          409
        );
      }
    }

    const now = Date.now();
    for (const snap of [liveSnap, liveLorrySnap, lorrySnap]) {
      const data = snap.data();
      if (!isFreshLiveDoc(data, now)) continue;
      const holder = String(data?.driverId || "").trim();
      if (holder && holder !== id) {
        const who = data?.driverName ? `${data.driverName} (${holder})` : holder;
        throw new LiveVehicleError(
          `Lorry ${plate} is already live with ${who}. Only one rider can go live with a lorry at a time.`,
          409
        );
      }
    }

    const liveMode = mode === "standby" ? "standby" : mode === "trip" ? "trip" : "manual";
    const claimFields = {
      id: lorryId,
      lorryId,
      plate,
      vehicleType,
      driverId: id,
      driverName,
      driverPhone,
      rider: driverName || id,
      isOutsideLorry: isOutsideDriver,
      ownershipType: isOutsideDriver ? "outside" : "company",
      isLive: true,
      isOnline: true,
      liveMode,
      availabilityMode: liveMode === "standby" ? "standby" : "gps",
      beatAt: now,
      updatedAt: now,
    };
    tx.set(lorryRef, claimFields, { merge: true });
    tx.set(liveRef, claimFields, { merge: true });
  });

  // Ensure a rider moving from one company lorry to another frees the previous lorry immediately
  await takeDriverOffline(id, undefined, { exceptPlate: plate }).catch(() => {});
  forgetLiveLorries();
  return { plate, lorryId };
}

/**
 * Checks whether `driverId` can update live status/GPS for `vehicleInput`, and rejects
 * when another rider holds the lorry live or on an active trip.
 */
export async function canDriverOperateVehicle(
  driverId: string,
  vehicleInput: string
): Promise<{ allowed: true } | { allowed: false; conflict: boolean; reason: string }> {
  const id = String(driverId || "").trim();
  const key = plateKey(String(vehicleInput || "").replace(/^lorry-/i, ""));
  if (!id || !key) return { allowed: false, conflict: false, reason: "Invalid lorry or driver." };

  const lorryId = `lorry-${key.toLowerCase()}`;
  const liveKey = key.toLowerCase();

  const [driverSnap, lockSnap, liveSnap, lorrySnap, plateOwner, registry] = await Promise.all([
    getDoc(doc(db, "drivers", id)),
    getDoc(doc(db, "driver_trip_locks", `plate_${key}`)),
    getDoc(doc(db, "lorries_live", liveKey)),
    getDoc(doc(db, "lorries", lorryId)),
    findOutsideOwnerByPlate(key),
    findVehicleDocs("lorries_registry", key),
  ]);
  const driver = driverSnap.data();
  if (!driver || driver.active === false) {
    return { allowed: false, conflict: false, reason: "Driver account is inactive." };
  }

  const lockData = lockSnap.data();
  const lockBookingIds = Array.isArray(lockData?.bookingIds) ? (lockData.bookingIds as string[]) : [];
  if (lockBookingIds.length > 0) {
    let holder = String(lockData?.driverId || "").trim();
    if (!holder) {
      const bSnap = await getDoc(doc(db, "bookings", lockBookingIds[0]));
      holder = String(bSnap.data()?.assignedDriverId || "").trim();
    }
    if (holder && holder !== id) {
      return {
        allowed: false,
        conflict: true,
        reason: `Lorry is currently on an active trip with ${holder}.`,
      };
    }
  }

  const now = Date.now();
  for (const snap of [liveSnap, lorrySnap]) {
    const data = snap.data();
    if (!isFreshLiveDoc(data, now)) continue;
    const holder = String(data?.driverId || "").trim();
    if (holder && holder !== id) {
      const who = data?.driverName ? `${data.driverName} (${holder})` : holder;
      return {
        allowed: false,
        conflict: true,
        reason: `Lorry is already live with ${who}.`,
      };
    }
  }

  if (driver.isOutsideDriver) {
    const ownKey = plateKey(driver.plate || plateOwner?.plateNumber);
    return ownKey === key
      ? { allowed: true }
      : { allowed: false, conflict: false, reason: "Outside owners can only drive their own vehicle." };
  }

  if (plateOwner || registry.some((v) => isOutsideRecord(v.data))) {
    // Allowed only if an active/open booking assigned this company rider to the outside lorry
    const assigned = String(liveSnap.data()?.driverId || lorrySnap.data()?.driverId || "") === id;
    return assigned
      ? { allowed: true }
      : { allowed: false, conflict: false, reason: "This lorry belongs to an outside owner." };
  }

  return registry.length > 0
    ? { allowed: true }
    : { allowed: false, conflict: false, reason: "Vehicle is not in Fleet Lorries." };
}

/** List vehicles available to `driverId` in the Driver App, annotated with live lock status. */
export async function listDriverVehicleOptions(driverId: string): Promise<DriverVehicleOption[]> {
  const id = String(driverId || "").trim();
  if (!id) return [];

  const [driverSnap, ownerSnap, fleet, liveSnap, locksSnap] = await Promise.all([
    getDoc(doc(db, "drivers", id)),
    getDoc(doc(db, "outside_employees", id)),
    publicFleet(),
    getDocs(collection(db, "lorries_live")),
    getDocs(collection(db, "driver_trip_locks")),
  ]);
  const driver = driverSnap.data() || {};
  const isOutsideDriver = Boolean(driver.isOutsideDriver || ownerSnap.exists());

  const now = Date.now();
  const activeHolders = new Map<string, { driverId: string; driverName?: string }>();
  for (const d of liveSnap.docs) {
    const data = d.data();
    if (!isFreshLiveDoc(data, now)) continue;
    const holderId = String(data.driverId || "").trim();
    const k = plateKey(data.plate || d.id.replace(/^lorry-/i, ""));
    if (k && holderId) {
      activeHolders.set(k, {
        driverId: holderId,
        driverName: typeof data.driverName === "string" && data.driverName.trim() ? data.driverName.trim() : holderId,
      });
    }
  }
  for (const d of locksSnap.docs) {
    if (!d.id.startsWith("plate_")) continue;
    const data = d.data();
    const ids = Array.isArray(data.bookingIds) ? data.bookingIds : [];
    const holderId = String(data.driverId || "").trim();
    if (ids.length === 0) continue;
    const k = d.id.replace(/^plate_/, "");
    if (k && !activeHolders.has(k) && holderId) {
      activeHolders.set(k, { driverId: holderId, driverName: holderId });
    }
  }

  if (isOutsideDriver) {
    const ownPlate = String(ownerSnap.data()?.plateNumber || driver.plate || "").trim().toUpperCase();
    if (!ownPlate) return [];
    const k = plateKey(ownPlate);
    const holder = activeHolders.get(k);
    const inUseByOther = Boolean(holder && holder.driverId !== id);
    return [
      {
        id: lorryDocId(ownPlate),
        plate: ownPlate,
        vehicleType: String(ownerSnap.data()?.vehicleType || driver.vehicleType || "Lorry"),
        baseCity: String(ownerSnap.data()?.baseCity || ""),
        isOutsideLorry: true,
        inUseByOther,
        myActive: Boolean(holder && holder.driverId === id),
        activeDriverName: inUseByOther ? holder?.driverName : undefined,
      },
    ];
  }

  return fleet
    .filter((v) => !v.isOutsideLorry && v.ownershipType !== "outside" && plateKey(v.plate))
    .map((v) => {
      const k = plateKey(v.plate);
      const holder = activeHolders.get(k);
      const inUseByOther = Boolean(holder && holder.driverId !== id);
      return {
        id: v.id,
        plate: v.plate,
        vehicleType: v.vehicleType || "Lorry Fleet",
        baseCity: v.startLocation || "",
        isOutsideLorry: false,
        inUseByOther,
        myActive: Boolean(holder && holder.driverId === id),
        activeDriverName: inUseByOther ? holder?.driverName : undefined,
      };
    })
    .sort((a, b) => a.plate.localeCompare(b.plate));
}
