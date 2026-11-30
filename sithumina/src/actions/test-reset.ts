"use server";

/** TEMPORARY: Admin-only data resets for live testing. See lib/test-reset.ts. */
import type { ActionResult } from "./types";
import { authorize } from "@/lib/auth/server";
import { deleteAllBookings, resetAllFinance } from "@/lib/test-reset";

async function adminOnly<T>(name: string, work: () => Promise<T>): Promise<ActionResult<T>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    const data = await work();
    console.warn(`${name} run by admin ${auth.session.uid}:`, JSON.stringify(data));
    return { success: true, data };
  } catch (err) {
    console.error(`${name} error:`, err);
    return { success: false, error: "The reset did not finish. Run it again to complete it." };
  }
}

export async function deleteAllBookingsAction() {
  return adminOnly("deleteAllBookingsAction", deleteAllBookings);
}

export async function resetAllFinanceAction() {
  return adminOnly("resetAllFinanceAction", resetAllFinance);
}
