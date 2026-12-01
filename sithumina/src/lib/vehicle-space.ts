/**
 * Whether a lorry can take more cargo. Set by its driver or the office, and kept
 * apart from the GPS records so that position updates never overwrite it.
 */
import { collection, db, doc, getDoc, getDocs, setDoc } from "@/lib/fs-server";
import { normalizeVehicleKey } from "@/lib/trip-state";

const SPACE = "vehicle_space";

/** An older answer no longer describes the lorry. */
const KEEP_FOR_MS = 24 * 60 * 60 * 1000;

export interface VehicleSpace {
  hasAvailableSpace: boolean;
  spaceNotes: string;
  updatedBy: "admin" | "driver";
  updatedAt: number;
}

const current = (data: Record<string, unknown> | undefined): VehicleSpace | null =>
  data && Date.now() - Number(data.updatedAt) < KEEP_FOR_MS ? (data as unknown as VehicleSpace) : null;

export async function readVehicleSpace(plate: string): Promise<VehicleSpace | null> {
  const key = normalizeVehicleKey(plate);
  return key ? current((await getDoc(doc(db, SPACE, key))).data()) : null;
}

/** Current answers by plate key. Empty if they cannot be read. */
export async function readAllVehicleSpace(): Promise<Map<string, VehicleSpace>> {
  const found = new Map<string, VehicleSpace>();
  try {
    for (const d of (await getDocs(collection(db, SPACE))).docs) {
      const space = current(d.data());
      if (space) found.set(d.id, space);
    }
  } catch (e) {
    console.warn("Cargo space could not be read:", e);
  }
  return found;
}

/** Notes are kept when none are given. */
export async function setVehicleSpace(
  plate: string,
  input: { hasAvailableSpace: boolean; spaceNotes?: string; updatedBy: "admin" | "driver" }
): Promise<VehicleSpace> {
  const key = normalizeVehicleKey(plate);
  if (!key) throw new Error("Vehicle number is required.");
  const previous = await readVehicleSpace(plate);
  const space: VehicleSpace = {
    hasAvailableSpace: input.hasAvailableSpace,
    spaceNotes: String(input.spaceNotes ?? previous?.spaceNotes ?? "").trim().slice(0, 200),
    updatedBy: input.updatedBy,
    updatedAt: Date.now(),
  };
  await setDoc(doc(db, SPACE, key), { ...space, plate: plate.trim().toUpperCase() });
  return space;
}
