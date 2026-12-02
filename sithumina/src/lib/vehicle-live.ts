/**
 * Taking lorries off the live map on the server. A lorry is on the map only
 * while a signed-in driver keeps it there, so signing out, a reset or a removal
 * has to clear it straight away rather than wait for a timeout.
 */
import { collection, db, deleteDoc, doc, getDocs, query, setDoc, where } from "@/lib/fs-server";
import { plateKey } from "@/lib/vehicle-docs";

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

/**
 * Remove this driver's lorries from the live map: one plate, or all of them.
 * Returns how many records were cleared.
 */
export async function takeDriverOffline(driverId: string, plate?: string): Promise<number> {
  const id = String(driverId || "").trim();
  if (!id) return 0;
  const wanted = plate ? plateKey(plate) : "";
  const [mirror, live] = await Promise.all([
    getDocs(query(collection(db, "lorries"), where("driverId", "==", id))),
    getDocs(query(collection(db, "lorries_live"), where("driverId", "==", id))),
  ]);
  const matches = (data: Record<string, unknown>, docId: string) =>
    !wanted || plateKey(data.plate) === wanted || plateKey(docId) === wanted;

  let cleared = 0;
  for (const d of mirror.docs) {
    if (!matches(d.data(), d.id)) continue;
    await setDoc(doc(db, "lorries", d.id), { ...OFFLINE_FIELDS, status: "empty", updatedAt: Date.now() }, { merge: true });
    cleared++;
  }
  for (const d of live.docs) {
    if (!matches(d.data(), d.id)) continue;
    await deleteDoc(doc(db, "lorries_live", d.id));
    cleared++;
  }
  return cleared;
}
