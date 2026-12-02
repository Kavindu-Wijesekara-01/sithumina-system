/**
 * The lorry a booking is given, which can be any lorry in the fleet whatever the
 * rider usually drives. Saved on the booking and its dispatch so every screen
 * names the same vehicle.
 */
import { findVehicleDocs, lorryDocId, plateKey } from "@/lib/vehicle-docs";

export interface BookingVehicle {
  vehicleId: string;
  vehiclePlate: string;
  /** The lorry's own type, when the fleet record has one. */
  vehicleType: string;
}

export async function bookingVehicle(plate?: string, lorryId?: string): Promise<BookingVehicle | null> {
  const clean = String(plate || "").trim().toUpperCase();
  if (!plateKey(clean)) return null;
  let records: Awaited<ReturnType<typeof findVehicleDocs>> = [];
  try {
    records = await findVehicleDocs("lorries_registry", clean);
  } catch (e) {
    console.warn("Fleet record could not be read:", e);
  }
  const record = records.find((r) => r.id === lorryDocId(clean)) || records[0];
  return {
    vehicleId: String(lorryId || record?.id || lorryDocId(clean)),
    vehiclePlate: clean,
    vehicleType: String(record?.data?.vehicleType || "").trim(),
  };
}

/** The fields to write on the booking when its lorry is chosen or changed. */
export function vehicleFieldsFor(
  vehicle: BookingVehicle,
  current: { vehicleType?: string; requestedVehicleType?: string } | null | undefined
): Record<string, string> {
  const fields: Record<string, string> = { vehicleId: vehicle.vehicleId, vehiclePlate: vehicle.vehiclePlate };
  if (vehicle.vehicleType) {
    fields.vehicleType = vehicle.vehicleType;
    // What the customer first asked for is kept
    const asked = current?.requestedVehicleType || current?.vehicleType;
    if (asked && asked !== vehicle.vehicleType) fields.requestedVehicleType = asked;
  }
  return fields;
}
