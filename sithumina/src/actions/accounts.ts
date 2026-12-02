 "use server";

import { ActionResult } from "./types";
import { AccountError, upsertAccount, disableAccount } from "@/lib/auth/accounts";
import { authorize } from "@/lib/auth/server";
import { looksLikePhone } from "@/lib/auth/identity";
import { normalizePhoneNumber } from "@/lib/phone-utils";
import { LoginError, describeDevice, resetDevice, type DriverDevice } from "@/lib/auth/driver-login";
import { getBookingsByCustomerPhone, upsertCustomerInStore } from "@/lib/server-store";

function failure(context: string, err: unknown): { success: false; error: string } {
  if (err instanceof AccountError) return { success: false, error: err.message };
  console.error(`${context} error:`, err);
  return { success: false, error: "Could not update the account. Please try again." };
}

/**
 * Customer self-registration. Without SMS we cannot prove who holds a number, so
 * a number that already has bookings can only be claimed by someone who knows
 * the NIC used on them. Booking numbers are sequential and can be guessed, so one
 * is accepted only when none of the bookings has a NIC.
 */
export async function registerCustomerAccountAction(input: {
  phone: string;
  password: string;
  name: string;
  proof?: string;
}): Promise<ActionResult<boolean>> {
  try {
    const phone = (input.phone || "").trim();
    const name = (input.name || "").trim();
    if (!looksLikePhone(phone)) return { success: false, error: "Enter a valid phone number." };
    if (name.length < 2) return { success: false, error: "Enter your name." };

    const history = await getBookingsByCustomerPhone(phone);
    if (history.length > 0) {
      const proof = (input.proof || "").trim().toUpperCase();
      const nics = history.map((b) => String(b.customerIdNumber || "").trim().toUpperCase()).filter(Boolean);
      const matches = nics.length > 0 ? nics.includes(proof) : history.some((b) => b.id.toUpperCase() === proof);
      if (!proof || !matches) {
        return {
          success: false,
          error: nics.length > 0
            ? "This number already has bookings. Enter the NIC used on them, or ask the office for help."
            : "This number already has bookings. Enter one of the booking IDs.",
          code: "PROOF_REQUIRED",
        };
      }
    }

    await upsertAccount({
      identifier: phone,
      password: input.password,
      displayName: name,
      claims: { role: "customer", customerPhone: normalizePhoneNumber(phone) },
      createOnly: true,
    });
    await upsertCustomerInStore({ phone, name });
    return { success: true, data: true };
  } catch (err) {
    return failure("registerCustomerAccountAction", err);
  }
}

/** Admin: which device a driver or external owner's ID is locked to. */
export async function getDriverDeviceAction(driverId: string): Promise<ActionResult<DriverDevice>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    return { success: true, data: await describeDevice(driverId || "") };
  } catch (err) {
    return failure("getDriverDeviceAction", err);
  }
}

/** Admin: sign the current device out and free the ID for a new one. */
export async function resetDriverDeviceAction(driverId: string): Promise<ActionResult<boolean>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    await resetDevice(driverId || "");
    return { success: true, data: true };
  } catch (err) {
    if (err instanceof LoginError) return { success: false, error: err.message };
    return failure("resetDriverDeviceAction", err);
  }
}

/** Admin: reset a customer's password. */
export async function resetCustomerPasswordAction(phone: string, password: string): Promise<ActionResult<boolean>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    if (!looksLikePhone(phone)) return { success: false, error: "Enter a valid phone number." };
    await upsertAccount({
      identifier: phone,
      password,
      claims: { role: "customer", customerPhone: normalizePhoneNumber(phone) },
    });
    return { success: true, data: true };
  } catch (err) {
    return failure("resetCustomerPasswordAction", err);
  }
}

export async function disableDriverAccountAction(driverId: string): Promise<ActionResult<boolean>> {
  const auth = await authorize("admin");
  if (!auth.ok) return auth.denied;
  try {
    await disableAccount((driverId || "").trim());
    return { success: true, data: true };
  } catch (err) {
    return failure("disableDriverAccountAction", err);
  }
}
