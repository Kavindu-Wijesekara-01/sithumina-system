/**
 * Company fleet vehicles. Not a "use server" module: callers apply their own
 * role checks. Outside vehicles are managed with their owners.
 */
import { db, collection, doc, getDocs, writeBatch } from "@/lib/fs-server";
import { findOutsideOwnerByPlate } from "@/lib/outside-owners";
import { findVehicleDocs, isOutsideRecord, lorryDocId, plateKey } from "@/lib/vehicle-docs";
import { forgetLiveLorries, forgetPublicFleet } from "@/lib/public-fleet";

export class FleetError extends Error {}

export interface FleetVehicleInput {
  plate: string;
  vehicleType: string;
  capacity?: string;
  maxWeight?: string;
  baseCity?: string;
  description?: string;
  images?: string[];
  /** Rider to put on this vehicle; empty leaves it unassigned. */
  driverId?: string;
}

/** Firestore refuses documents over 1 MiB. */
const MAX_PHOTO_CHARACTERS = 900_000;

export async function saveFleetVehicle(input: FleetVehicleInput, options: { isNew: boolean }): Promise<void> {
  const plate = String(input.plate || "").trim().toUpperCase();
  if (!plateKey(plate) || plate.includes("/")) throw new FleetError("Enter a valid vehicle number.");
  const images = (input.images || []).filter((i) => typeof i === "string" && i && !i.startsWith("/img")).slice(0, 3);
  if (images.join("").length > MAX_PHOTO_CHARACTERS) {
    throw new FleetError("The photos are too large. Use smaller images (about 200 KB each).");
  }

  const [registry, mirrors, owner, drivers] = await Promise.all([
    findVehicleDocs("lorries_registry", plate),
    findVehicleDocs("lorries", plate),
    findOutsideOwnerByPlate(plate),
    getDocs(collection(db, "drivers")),
  ]);
  if (owner || registry.some((v) => isOutsideRecord(v.data))) {
    throw new FleetError(`Vehicle ${plate} belongs to an outside owner. Manage it under Outside Employees.`);
  }
  if (options.isNew && registry.length > 0) throw new FleetError(`Vehicle ${plate} is already in the fleet.`);

  const id = lorryDocId(plate);
  const now = Date.now();
  // Company fleet lorries have no permanently assigned rider; any rider can pick them live or on a booking.
  const details = {
    plate,
    vehicleType: String(input.vehicleType || "").trim() || "Lorry",
    capacity: String(input.capacity || "").trim(),
    maxWeight: String(input.maxWeight || "").trim(),
    baseCity: String(input.baseCity || "").trim(),
    startLocation: String(input.baseCity || "").trim(),
    description: String(input.description || "").trim(),
    images,
    imageUrl: images[0] || "",
    ownershipType: "company",
    rider: "Unassigned",
    driverName: "",
    driverId: "",
    driverPhone: "",
    updatedAt: now,
  };

  const batch = writeBatch(db);
  const targets = (found: typeof registry, name_: "lorries_registry" | "lorries") =>
    found.length > 0 ? found.map((v) => v.ref) : [doc(db, name_, id)];
  // A new record starts empty; editing never resets the status or creation date
  const created = (found: typeof registry) => (found.length === 0 ? { id, status: "empty", createdAt: now } : {});
  for (const ref of targets(registry, "lorries_registry")) {
    batch.set(ref, { ...details, ...created(registry) }, { merge: true });
  }
  for (const ref of targets(mirrors, "lorries")) {
    batch.set(ref, { ...details, ...created(mirrors) }, { merge: true });
  }

  // Clear any legacy permanent rider-to-lorry assignment for this company plate
  for (const d of drivers.docs) {
    if (plateKey(d.data().plate) === plateKey(plate)) {
      batch.set(doc(db, "drivers", d.id), { plate: "", updatedAt: now }, { merge: true });
    }
  }
  batch.delete(doc(db, "rider_keys", `plate_${plateKey(plate)}`));
  await batch.commit();
  forgetPublicFleet();
  forgetLiveLorries();
}

export async function removeFleetVehicle(identifier: string): Promise<void> {
  const raw = String(identifier || "").trim();
  const plate = raw.replace(/^lorry-/i, "").toUpperCase();
  if (!plateKey(plate)) throw new FleetError("Vehicle number is required.");
  const [registry, mirrors, live, owner, drivers] = await Promise.all([
    findVehicleDocs("lorries_registry", plate),
    findVehicleDocs("lorries", plate),
    findVehicleDocs("lorries_live", plate),
    findOutsideOwnerByPlate(plate),
    getDocs(collection(db, "drivers")),
  ]);
  if (owner || registry.some((v) => isOutsideRecord(v.data))) {
    throw new FleetError("Outside vehicles are managed under Outside Employees.");
  }
  const batch = writeBatch(db);
  for (const v of [...registry, ...mirrors, ...live]) batch.delete(v.ref);
  for (const d of drivers.docs) {
    if (plateKey(d.data().plate) === plateKey(plate)) {
      batch.set(doc(db, "drivers", d.id), { plate: "", updatedAt: Date.now() }, { merge: true });
    }
  }
  batch.delete(doc(db, "rider_keys", `plate_${plateKey(plate)}`));
  await batch.commit();
  forgetPublicFleet();
  forgetLiveLorries();
}
