/**
 * The only vehicle data visitors may see. Fields are copied one by one, so owner
 * names, NIC numbers, driver names, driver IDs and phone numbers never leave the
 * server, even if new fields are added to the stored records.
 */
import { db, collection, doc, getDoc, getDocs, query, where } from "@/lib/fs-server";
import { isOutsideRecord, plateKey } from "@/lib/vehicle-docs";
import { listActiveBookings } from "@/lib/trip-workflow";
import { readAllVehicleSpace } from "@/lib/vehicle-space";
import { estimatedEmpty } from "@/lib/trip-eta";

const MINUTE = 60 * 1000;
/**
 * An empty lorry online by hand reports every few minutes at the slowest. Three
 * missed reports and it is off the map.
 */
const LIVE_FOR_MS = 10 * MINUTE;
/**
 * A loaded lorry, on a booking trip or marked Loaded by its rider, often crosses
 * places with no signal, so it stays for half an hour with its "Updated Xm ago".
 * A booking trip still leaves the map the moment its last load is dropped.
 */
const LOADED_FOR_MS = 30 * MINUTE;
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
    /** For a loaded lorry: when and where it should be empty again. */
    emptyAt: undefined as number | undefined,
    emptyTown: "",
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

interface RunningTrip {
  drivers: Set<string>;
  emptyAt?: number;
}

/**
 * Bookings running now, by plate: who is doing them and when the lorry should be
 * empty. Only that time is shared. Where a booking picks up and drops off belongs
 * to the customer and the office; visitors see the route the rider enters.
 */
async function runningTrips(): Promise<Map<string, RunningTrip>> {
  const trips = new Map<string, RunningTrip>();
  const lastEnd = new Map<string, number>();
  for (const b of await listActiveBookings()) {
    const key = plateKey(String(b.assignedPlate || b.selectedVehiclePlate || ""));
    if (!key) continue;
    let trip = trips.get(key);
    if (!trip) trips.set(key, (trip = { drivers: new Set() }));
    if (b.assignedDriverId) trip.drivers.add(String(b.assignedDriverId));
    // The lorry is empty after its last drop-off
    const end = estimatedEmpty(b as Parameters<typeof estimatedEmpty>[0]);
    if (end !== null && end >= (lastEnd.get(key) ?? 0)) {
      lastEnd.set(key, end);
      trip.emptyAt = end;
    }
  }
  return trips;
}

/**
 * What a record says about its route, for a lorry live only because of a booking.
 * An app that publishes a booking's own pickup and drop-off writes them here, so
 * they are dropped: the map shows a route only when the rider entered it.
 */
const NO_ROUTE = {
  route: "",
  startLocation: "",
  endLocation: "",
  routeFrom: "",
  routeTo: "",
  travelRoute: "",
  viaWaypoints: [] as PublicLorry["viaWaypoints"],
  startLat: undefined,
  startLng: undefined,
  endLat: undefined,
  endLng: undefined,
  finalDestination: "",
  returnRoute: "",
};

/** When the lorry last reported, by the server's clock. Zero if it never has. */
const heartbeat = (v: unknown): number => millis(v);

/**
 * Only lorries a signed-in driver keeps on the map are listed:
 *  - "manual": the driver went online and sent a position within 10 minutes (30 when
 *    Loaded or running a booking);
 *  - "trip": the driver accepted a booking that is still running, and sent one within 30 minutes;
 *  - "standby": the driver parked at a town, within 12 hours.
 * An app from before these reasons existed writes none, so its record counts as a
 * trip when that driver has a booking running on that lorry, and as nothing else.
 * A record that is old, or whose trip is over, is never shown.
 * A rider who is online says for themselves whether the lorry is Loaded or Empty.
 */
async function readLive(): Promise<PublicLorry[]> {
  const [live, mirror, trips, spaces] = await Promise.all([
    getDocs(query(collection(db, "lorries_live"), where("isLive", "==", true))),
    getDocs(query(collection(db, "lorries"), where("isLive", "==", true))),
    runningTrips().catch((e) => {
      // Trips that cannot be checked are not trusted
      console.warn("Running trips could not be read:", e);
      return new Map<string, RunningTrip>();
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
    const jobs = trips.get(key);
    const driver = String(data.driverId || "");
    const doing = Boolean(jobs && (!driver || jobs.drivers.has(driver)));
    const olderApp = lorry.liveMode === "";
    // An older app's heartbeat is stamped by the server on each position; failing that, its last write
    const beat = heartbeat(data.beatAt) || (olderApp && doing ? d.updatedTime() : 0);
    if (!beat) continue;

    const age = now - beat;
    const visible =
      lorry.liveMode === "standby"
        ? Boolean(lorry.parkedTown) && !jobs && age <= STAND_FOR_MS
        : lorry.liveMode === "trip" || olderApp
          ? doing && age <= LOADED_FOR_MS
          : lorry.liveMode === "manual" && age <= (lorry.status === "on_trip" || doing ? LOADED_FOR_MS : LIVE_FOR_MS);
    if (!visible) continue;

    // A vehicle can have several records; the most recent one counts
    const other = byPlate.get(key);
    if (other && other.updatedAt >= beat) continue;
    const space = spaces.get(key);
    // Live because of a booking, not because the rider went online and set a route
    const bookingOnly = lorry.liveMode === "trip" || olderApp;
    byPlate.set(key, {
      ...lorry,
      ...(bookingOnly ? NO_ROUTE : {}),
      updatedAt: beat,
      // A rider who is online chooses Loaded or Empty; a booking trip is always loaded
      status: bookingOnly && jobs ? "on_trip" : lorry.status,
      onBookingTrip: Boolean(jobs),
      emptyAt: lorry.status === "on_trip" || bookingOnly ? jobs?.emptyAt : undefined,
      emptyTown: "",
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
