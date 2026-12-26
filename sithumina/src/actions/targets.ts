"use server";

import { authorize } from "@/lib/auth/server";
import { db, doc, getDoc, setDoc } from "@/lib/fs-server";
import type { ActionResult } from "./types";

const TARGETS = () => doc(db, "settings", "income_targets");

/** The monthly income targets by month (YYYY-MM). */
export async function getIncomeTargetsAction(): Promise<ActionResult<Record<string, number>>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    const snap = await getDoc(TARGETS());
    return { success: true, data: snap.exists() ? snap.data().months || {} : {} };
  } catch (err) {
    console.error("getIncomeTargetsAction error:", err);
    return { success: false, error: "Failed to load the income target." };
  }
}

/** Set the target from this month on. Zero means no target. */
export async function saveIncomeTargetAction(month: string, amount: number): Promise<ActionResult<{ month: string; amount: number }>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  const value = Math.round(Number(amount) * 100) / 100;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { success: false, error: "Choose a month." };
  if (!Number.isFinite(value) || value < 0) return { success: false, error: "Enter the target amount." };
  try {
    await setDoc(TARGETS(), { months: { [month]: value }, updatedAt: Date.now() }, { merge: true });
    return { success: true, data: { month, amount: value } };
  } catch (err) {
    console.error("saveIncomeTargetAction error:", err);
    return { success: false, error: "Failed to save the income target." };
  }
}
