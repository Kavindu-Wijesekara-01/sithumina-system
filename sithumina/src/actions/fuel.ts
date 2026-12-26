"use server";

import { authorize } from "@/lib/auth/server";
import { db, collection, doc, getDocs, setDoc, deleteDoc, orderBy, query, where } from "@/lib/fs-server";
import { fuelProblem, type FuelRecord } from "@/lib/fuel";
import { todayYmd } from "@/lib/ledger";
import type { ActionResult } from "./types";

const COL = "fuel_logs";

const toRecord = (id: string, data: Record<string, unknown>): FuelRecord => ({
  id,
  plate: String(data.plate || "").trim().toUpperCase(),
  date: String(data.date || ""),
  meterReading: Number(data.meterReading) || 0,
  litres: Number(data.litres) || 0,
  pricePerLitre: Number(data.pricePerLitre) || 0,
  totalCost: Number(data.totalCost) || undefined,
  fullTank: data.fullTank === true,
  station: data.station ? String(data.station) : undefined,
  notes: data.notes ? String(data.notes) : undefined,
  createdAt: Number(data.createdAt) || 0,
  updatedAt: Number(data.updatedAt) || 0,
});

/** Every fuel record, or only those of the given days. */
export async function getFuelRecordsAction(days: { from?: string; to?: string } = {}): Promise<ActionResult<FuelRecord[]>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    const snap = await getDocs(
      query(
        collection(db, COL),
        ...(days.from ? [where("date", ">=", days.from)] : []),
        ...(days.to ? [where("date", "<=", days.to)] : []),
        orderBy("date", "desc")
      )
    );
    return { success: true, data: snap.docs.map((d) => toRecord(d.id, d.data())) };
  } catch (err) {
    console.error("getFuelRecordsAction error:", err);
    return { success: false, error: "Failed to load fuel records." };
  }
}

export async function saveFuelRecordAction(input: {
  id?: string;
  plate: string;
  date: string;
  meterReading: number;
  litres: number;
  /** The amount on the bill. The price per litre follows from it. */
  totalCost: number;
  fullTank: boolean;
  station?: string;
  notes?: string;
}): Promise<ActionResult<FuelRecord>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    const plate = String(input.plate || "").trim().toUpperCase();
    const date = String(input.date || "").trim();
    const meterReading = Number(input.meterReading);
    const litres = Number(input.litres);
    const totalCost = Math.round(Number(input.totalCost) * 100) / 100;
    const pricePerLitre = Math.round((totalCost / litres) * 100) / 100;
    if (!plate) return { success: false, error: "Select a lorry." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { success: false, error: "Enter the date." };
    if (!Number.isFinite(meterReading) || meterReading <= 0) return { success: false, error: "Enter the meter reading." };
    if (!Number.isFinite(litres) || litres <= 0) return { success: false, error: "Enter the litres." };
    if (!Number.isFinite(totalCost) || totalCost <= 0) return { success: false, error: "Enter the price per litre or the total cost." };

    const now = Date.now();
    const id = input.id?.trim() || `FUEL-${now}-${Math.floor(100 + Math.random() * 900)}`;
    const snap = await getDocs(query(collection(db, COL), where("plate", "==", plate)));
    const saved = snap.docs.map((d) => toRecord(d.id, d.data()));
    const problem = fuelProblem({ id, plate, date, meterReading, litres }, saved, todayYmd());
    if (problem) return { success: false, error: problem };

    const record: FuelRecord = {
      id,
      plate,
      date,
      meterReading,
      litres,
      pricePerLitre,
      totalCost,
      fullTank: input.fullTank === true,
      station: String(input.station || "").trim().replace(/\s+/g, " ").slice(0, 80),
      notes: String(input.notes || "").trim(),
      createdAt: saved.find((r) => r.id === id)?.createdAt || now,
      updatedAt: now,
    };
    await setDoc(doc(db, COL, id), { ...record }, { merge: true });
    return { success: true, data: record };
  } catch (err) {
    console.error("saveFuelRecordAction error:", err);
    return { success: false, error: "Failed to save the fuel record." };
  }
}

export async function deleteFuelRecordAction(id: string): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    const cleanId = String(id || "").trim();
    if (!cleanId) return { success: false, error: "Record ID is required." };
    await deleteDoc(doc(db, COL, cleanId));
    return { success: true, data: { id: cleanId } };
  } catch (err) {
    console.error("deleteFuelRecordAction error:", err);
    return { success: false, error: "Failed to delete the fuel record." };
  }
}
