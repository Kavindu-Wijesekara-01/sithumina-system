"use server";

import { authorize } from "@/lib/auth/server";
import { db, collection, doc, getDocs, setDoc, deleteDoc, orderBy, query, limit } from "@/lib/fs-server";
import type { ActionResult } from "./types";
import type { MaintenanceRecord } from "@/lib/maintenance";

const COL = "vehicle_maintenance";

export async function getMaintenanceRecordsAction(): Promise<ActionResult<MaintenanceRecord[]>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    const snap = await getDocs(query(collection(db, COL), orderBy("date", "desc"), limit(2000)));
    const records: MaintenanceRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        plate: String(data.plate || "").trim().toUpperCase(),
        vehicleType: String(data.vehicleType || "").trim(),
        partType: String(data.partType || "").trim(),
        date: String(data.date || "").trim(),
        meterReading: Number(data.meterReading) || 0,
        cost: Number(data.cost) > 0 ? Number(data.cost) : undefined,
        garage: data.garage ? String(data.garage).trim() : undefined,
        notes: data.notes ? String(data.notes).trim() : undefined,
        createdAt: Number(data.createdAt) || 0,
        updatedAt: Number(data.updatedAt) || Number(data.createdAt) || 0,
      };
    });
    return { success: true, data: records };
  } catch (err) {
    console.error("getMaintenanceRecordsAction error:", err);
    return { success: false, error: "Failed to load maintenance records." };
  }
}

export async function saveMaintenanceRecordAction(input: {
  id?: string;
  plate: string;
  vehicleType?: string;
  partType: string;
  date: string;
  meterReading: number;
  cost?: number;
  garage?: string;
  notes?: string;
}): Promise<ActionResult<MaintenanceRecord>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    const plate = String(input.plate || "").trim().toUpperCase();
    const partType = String(input.partType || "").trim();
    const date = String(input.date || "").trim();
    const meterReading = Number(input.meterReading);

    if (!plate) return { success: false, error: "Vehicle plate is required." };
    if (!partType) return { success: false, error: "Part or service type is required." };
    if (!date) return { success: false, error: "Date is required." };
    if (!Number.isFinite(meterReading) || meterReading < 0) {
      return { success: false, error: "Valid meter reading (KM) is required." };
    }

    const now = Date.now();
    const id = input.id?.trim() || `MNT-${now}-${Math.floor(100 + Math.random() * 900)}`;
    const record: MaintenanceRecord = {
      id,
      plate,
      vehicleType: String(input.vehicleType || "").trim(),
      partType,
      date,
      meterReading,
      cost: input.cost !== undefined && Number(input.cost) > 0 ? Number(input.cost) : undefined,
      garage: input.garage?.trim() || undefined,
      notes: input.notes?.trim() || undefined,
      createdAt: input.id ? now : now,
      updatedAt: now,
    };

    const payload = Object.fromEntries(
      Object.entries(record).filter(([, v]) => v !== undefined)
    );
    await setDoc(doc(db, COL, id), payload, { merge: true });

    return { success: true, data: record };
  } catch (err) {
    console.error("saveMaintenanceRecordAction error:", err);
    return { success: false, error: "Failed to save maintenance record." };
  }
}

export async function deleteMaintenanceRecordAction(id: string): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    const cleanId = String(id || "").trim();
    if (!cleanId) return { success: false, error: "Record ID is required." };
    await deleteDoc(doc(db, COL, cleanId));
    return { success: true, data: { id: cleanId } };
  } catch (err) {
    console.error("deleteMaintenanceRecordAction error:", err);
    return { success: false, error: "Failed to delete maintenance record." };
  }
}
