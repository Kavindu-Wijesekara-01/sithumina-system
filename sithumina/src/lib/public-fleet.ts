/**
 * The only vehicle data visitors may see. Fields are copied one by one, so owner
 * names, NIC numbers, driver names, driver IDs and phone numbers never leave the
 * server, even if new fields are added to the stored records.
 */
import { db, collection, doc, getDoc, getDocs, query, where } from "@/lib/fs-server";
import { isOutsideRecord, plateKey } from "@/lib/vehicle-docs";
import { listActiveBookings } from "@/lib/trip-workflow";
import { readAllVehicleSpace } from "@/lib/vehicle-space";

const MINUTE = 60 * 1000;
/**
 * A lorry sending GPS (online by hand, or on an accepted trip) reports every few
 * minutes at the slowest. Three missed reports and it is off the map.
 */
const LIVE_FOR_MS = 10 * MINUTE;
/** A stand listing sends no GPS: it stays until the rider ends it, and at most this long. */
const STAND_FOR_MS = 12 * 60 * MINUTE;

type Data = Record<string, any>;

/** Phone numbers and NIC numbers typed into free text are removed too. */
const text = (v: unknown) =>
  String(v ?? "")
    .replace(/(?:\+?94|0)[\s-]?7\d(?:[\s-]?\d){7}/g, "")
    .replace(/\b(?:\d{9}[vVxX]|\d{12})\b/g, "")
    .trim();

const number = (v: unknown) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : undefined);

const millis = (v: any): number =>
  typeof v === "number" ? v : typeof v?.toMillis === "function" ? v.toMillis() : Number(v?.seconds) * 1000 || 0;

const rawPhotos = (data: Data): string[] => {
  const list = Array.isArray(data.images) && data.images.length > 0 ? data.images : [data.imageUrl];
  return list.filter((i: unknown): i is string => typeof i === "string" && Boolean(i) && !i.startsWith("/img"));
};

/** Uploaded photos are linked rather than embedded, keeping the list small. */
const photos = (id: string, data: Data) =>
  rawPhotos(data).map((image, n) =>
    image.startsWith("data:")
      ? `/api/lorries/photo?id=${encodeURIComponent(id)}&n=${n}&v=${image.length}`
      : image
  );

function toPublic(id: string, data: Data) {
  const plate = String(data.plate || data.vehiclePlate || data.vehicleNumber || id.replace(/^lorry-/i, ""))
    .trim()
    .toUpperCase();
  const images = photos(id, data);
  const outside = isOutsideRecord(data);
  return {
    // Some older records are keyed by Driver ID, so the ID is rebuilt from the plate
    id: id.startsWith("lorry-") ? id : `lorry-${plateKey(plate).toLowerCase()}`,
    plate,
    route: text(data.route),
    vehicleType: text(data.vehicleType || data.type),
    capacity: text(data.capacity || data.availableCapacityKg || data.availableSpace),
    maxWeight: text(data.maxWeight),
    imageUrl: images[0] || "",
    images,
    description: text(data.description),
    startLocation: text(data.startLocation || data.routeFrom || data.baseCity),
    endLocation: text(data.endLocation || data.routeTo),
    routeFrom: text(data.routeFrom || data.startLocation),
    routeTo: text(data.routeTo || data.endLocation),
    hasAvailableSpace: data.hasAvailableSpace !== false,
    spaceNotes: text(data.spaceNotes),
    /** Why the lorry is live: "manual" (online), "trip" (accepted booking) or "standby" (parked at a town). */
    liveMode: ["manual", "trip", "standby"].includes(data.liveMode) ? (data.liveMode as string) : "",
    parkedTown: text(data.parkedTown),
    /** "standby": waiting at a stand without live GPS. */
    availabilityMode: data.liveMode === "standby" ? "standby" : "gps",
    /** True while a booking trip is running: a new booking travels as a shared load. */
    onBookingTrip: false,
    travelRoute: text(data.travelRoute),
    viaWaypoints: Array.isArray(data.viaWaypoints)
      ? data.viaWaypoints.map((w: Data) => ({ name: text(w?.name), lat: Number(w?.lat), lng: Number(w?.lng) }))
      : [],
    startLat: number(data.startLat),
    startLng: number(data.startLng),
    endLat: number(data.endLat),
    endLng: number(data.endLng),
    emptyTime: text(data.emptyTime),
    returnRoute: text(data.returnRoute),
    finalDestination: text(data.destination || data.finalDestination),
    availableSpace: text(data.availableSpace),
    availableCapacityKg: text(data.availableWeight || data.availableCapacityKg),
    hasFreezer: Boolean(data.freezer ?? data.hasFreezer),
    hasHelper: Boolean(data.helper ?? data.hasHelper),
    lat: number(data.lat) ?? 6.9271,
    lng: number(data.lng) ?? 79.8612,
    heading: Number(data.heading) || 0,
    speedKmH: Number(data.speedKmH) || 0,
    status: data.status === "on_trip" ? "on_trip" : data.status === "offline" ? "offline" : "empty",
    lastUpdated: text(data.lastUpdated) || "Available",
    updatedAt: millis(data.updatedAt) || Date.now(),
    isOnline: data.isOnline !== false,
    isLive: data.isLive === true,
    isAvailable: data.isAvailable !== false,
    isOutsideLorry: outside,
    ownershipType: outside ? "outside" : "company",
  };
}

export type PublicLorry = ReturnType<typeof toPublic>;

/** Every registered vehicle, one per plate. */
export async function publicFleet(): Promise<PublicLorry[]> {
  const snap = await getDocs(collection(db, "lorries_registry"));
  const byPlate = new Map<string, PublicLorry>();
  for (const d of snap.docs) {
    const lorry = toPublic(d.id, d.data());
    const key = plateKey(lorry.plate);
    if (key && (!byPlate.has(key) || d.id.startsWith("lorry-"))) byPlate.set(key, lorry);
  }
  return Array.from(byPlate.values());
}

let liveCache: { at: number; value: Promise<PublicLorry[]> } | null = null;

/** Bookings running now: plate key to the drivers doing them. */
async function runningTrips(): Promise<Map<string, Set<string>>> {
  const trips = new Map<string, Set<string>>();
  for (const b of await listActiveBookings()) {
    const key = plateKey(String(b.assignedPlate || b.selectedVehiclePlate || ""));
    if (!key) continue;
    if (!trips.has(key)) trips.set(key, new Set());
    if (b.assignedDriverId) trips.get(key)!.add(String(b.assignedDriverId));
  }
  return trips;
}

/** When the lorry last reported, by the server's clock. Zero if it never has. */
const heartbeat = (v: unknown): number => millis(v);

/**
 * Only lorries a signed-in driver keeps on the map are listed:
 *  - "manual": the driver went online and sent a position within 10 minutes;
 *  - "trip": the driver accepted a booking that is still running, and sent one within 10 minutes;
 *  - "standby": the driver parked at a town, within 12 hours.
 * A record without a heartbeat or a reason, an old one, or one whose trip is over, is never shown.
 */
async function readLive(): Promise<PublicLorry[]> {
  const [live, mirror, trips, spaces] = await Promise.all([
    getDocs(query(collection(db, "lorries_live"), where("isLive", "==", true))),
    getDocs(query(collection(db, "lorries"), where("isLive", "==", true))),
    runningTrips().catch((e) => {
      // Trips that cannot be checked are not trusted
      console.warn("Running trips could not be read:", e);
      return new Map<string, Set<string>>();
    }),
    readAllVehicleSpace(),
  ]);
  const now = Date.now();
  const byPlate = new Map<string, PublicLorry>();
  for (const d of [...live.docs, ...mirror.docs]) {
    const data = d.data();
    const lorry = toPublic(d.id, data);
    const key = plateKey(lorry.plate);
    if (!key || data.isLive !== true || lorry.status === "offline" || data.isOnline === false) continue;
    const beat = heartbeat(data.beatAt);
    if (!beat) continue;

    const jobs = trips.get(key);
    const driver = String(data.driverId || "");
    const fresh = now - beat <= LIVE_FOR_MS;
    const visible =
      lorry.liveMode === "standby"
        ? Boolean(lorry.parkedTown) && !jobs && now - beat <= STAND_FOR_MS
        : lorry.liveMode === "trip"
          ? Boolean(jobs && (!driver || jobs.has(driver))) && fresh
          : lorry.liveMode === "manual" && fresh;
    if (!visible) continue;

    // A vehicle can have several records; the most recent one counts
    const other = byPlate.get(key);
    if (other && other.updatedAt >= beat) continue;
    const space = spaces.get(key);
    byPlate.set(key, {
      ...lorry,
      updatedAt: beat,
      status: jobs ? "on_trip" : lorry.status,
      onBookingTrip: Boolean(jobs),
      hasAvailableSpace: space ? space.hasAvailableSpace : lorry.hasAvailableSpace,
      spaceNotes: space ? text(space.spaceNotes) : lorry.spaceNotes,
    });
  }
  return Array.from(byPlate.values());
}

/** Show a change on the next request instead of after the cache expires. */
export function forgetLiveLorries(): void {
  liveCache = null;
}

/** Vehicles broadcasting now. Shared by requests arriving within a few seconds. */
export function publicLiveLorries(): Promise<PublicLorry[]> {
  if (!liveCache || Date.now() - liveCache.at > 4000) {
    const value = readLive();
    liveCache = { at: Date.now(), value };
    value.catch(() => (liveCache = null));
  }
  return liveCache.value;
}

/** One uploaded vehicle photo, decoded. Only raster images are served. */
export async function publicPhoto(id: string, index: number): Promise<{ type: string; bytes: Buffer } | null> {
  if (!id || id.includes("/") || !Number.isInteger(index) || index < 0 || index > 9) return null;
  const slug = id.replace(/^lorry-/i, "");
  for (const name of ["lorries_registry", "lorries"]) {
    for (const docId of new Set([id, slug.toUpperCase()])) {
      const snap = await getDoc(doc(db, name, docId));
      if (!snap.exists()) continue;
      const match = rawPhotos(snap.data())[index]?.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/);
      if (match) return { type: match[1], bytes: Buffer.from(match[2], "base64") };
    }
  }
  return null;
}
