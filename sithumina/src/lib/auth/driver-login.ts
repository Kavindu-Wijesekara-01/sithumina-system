/**
 * Sign-in for company riders and outside owners with the Driver ID alone.
 *
 * Driver IDs are short and numbered in order, so the ID is not a secret. What
 * protects an account is the device lock: the first phone or browser to sign in
 * with an ID keeps it, and every other device is refused until the Admin resets
 * it. Attempts by any other device are limited per network address.
 *
 *  - driver_devices/{ID}   SHA-256 of the key held by the locked device
 *  - login_limits/{hash}   recent attempts from one address
 *
 * Both collections are readable and writable by the server only.
 * Not a "use server" module: the route and actions apply their own checks.
 */
import { createHash } from "node:crypto";
import { adminAuth } from "@/lib/firebase-admin";
import { db, doc, getDoc, runTransaction, setDoc, deleteDoc } from "@/lib/fs-server";
import { deleteAccount } from "@/lib/auth/accounts";
import { loginEmail } from "@/lib/auth/identity";
import { ensureDriverRecord } from "@/lib/riders";
import { takeDriverOffline } from "@/lib/vehicle-live";

const DEVICES = "driver_devices";
const LIMITS = "login_limits";
const WINDOW_MS = 15 * 60 * 1000;
/** Attempts from unlocked devices allowed per address in a window. */
const MAX_ATTEMPTS = 20;

export type DevicePlatform = "web" | "android" | "ios";

export class LoginError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const NOT_RECOGNISED = "That ID is not recognised or is inactive. Capital letters matter. Contact the office if it should work.";
const LOCKED = "This ID is already in use on another phone or browser. Ask the office to reset it.";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export const isDriverId = (v: string) => /^[A-Za-z0-9-]{2,40}$/.test(v);
export const isDeviceKey = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{32,128}$/.test(v);

/** Count this attempt before doing anything, so parallel guesses are all counted. */
async function takeAttempt(address: string): Promise<void> {
  const ref = doc(db, LIMITS, hash(address));
  await runTransaction(db, async (tx) => {
    const now = Date.now();
    const current = (await tx.get(ref)).data();
    const fresh = !current || now - Number(current.since) >= WINDOW_MS;
    const count = fresh ? 0 : Number(current.count) || 0;
    if (count >= MAX_ATTEMPTS) {
      throw new LoginError("Too many sign-in attempts. Wait 15 minutes and try again.", 429);
    }
    tx.set(ref, { since: fresh ? now : Number(current!.since), count: count + 1 });
  });
}

/**
 * The Firebase account for a driver: no password, role "driver". An account that
 * has a password (an older sign-in, or one somebody else registered) is replaced.
 */
async function driverAccount(driverId: string, name: string, firstLock: boolean): Promise<string> {
  const auth = adminAuth();
  const email = loginEmail(driverId);
  const find = () =>
    auth.getUserByEmail(email).catch((e) => {
      if ((e as { code?: string }).code === "auth/user-not-found") return null;
      throw e;
    });

  let user = await find();
  if (user?.customClaims?.role && user.customClaims.role !== "driver") {
    throw new LoginError(NOT_RECOGNISED, 401);
  }
  const hasPassword = Boolean(user?.providerData.some((p) => p.providerId === "password"));
  // A newly locked device starts clean: earlier sessions of this ID end here
  if (user && (firstLock || hasPassword)) {
    await deleteAccount(driverId);
    user = null;
  }
  if (!user) {
    try {
      user = await auth.createUser({ email, displayName: name || driverId });
    } catch (e) {
      // Two sign-ins from the same device at once
      if ((e as { code?: string }).code !== "auth/email-already-exists") throw e;
      user = await auth.getUserByEmail(email);
    }
  }
  if (user.customClaims?.role !== "driver" || user.customClaims?.driverId !== driverId) {
    await auth.setCustomUserClaims(user.uid, { role: "driver", driverId });
  }
  return user.uid;
}

export async function signInDriver(input: {
  driverId: string;
  /** Keys this device holds; the first is used when the ID is not locked yet. */
  keys: string[];
  platform: DevicePlatform;
  address: string;
}): Promise<{ token: string; driverId: string; key: string }> {
  const driverId = input.driverId.trim();
  const keys = input.keys.filter(isDeviceKey);
  if (!isDriverId(driverId)) throw new LoginError(NOT_RECOGNISED, 401);
  if (keys.length === 0) throw new LoginError("This device could not be identified. Please update the app.", 400);

  const ref = doc(db, DEVICES, driverId);
  const held = (await getDoc(ref)).data();
  // The locked device holds a long random key, so it is never limited. This
  // keeps a rider signing in when strangers share the same mobile network.
  if (!keys.some((k) => hash(k) === held?.hash)) await takeAttempt(input.address);

  // The exact ID, case included, must name an active driver record
  const driver = await ensureDriverRecord(driverId);
  if (!driver || driver.active === false) throw new LoginError(NOT_RECOGNISED, 401);

  if (input.platform === "web") {
    const owner = driver.isOutsideDriver || (await getDoc(doc(db, "outside_employees", driverId))).exists();
    // Otherwise a rider trying the website would lock their ID to the browser
    if (!owner) throw new LoginError("Company riders sign in on the Driver App.", 403);
  }

  const lock = await runTransaction(db, async (tx) => {
    const existing = (await tx.get(ref)).data();
    const now = Date.now();
    if (!existing) {
      tx.set(ref, { hash: hash(keys[0]), platform: input.platform, boundAt: now, lastUsedAt: now });
      return { key: keys[0], first: true };
    }
    const key = keys.find((k) => hash(k) === existing.hash);
    if (!key) throw new LoginError(LOCKED, 403);
    tx.set(ref, { lastUsedAt: now }, { merge: true });
    return { key, first: false };
  });

  const uid = await driverAccount(driverId, String(driver.name || ""), lock.first);
  const token = await adminAuth().createCustomToken(uid);
  return { token, driverId, key: lock.key };
}

export interface DriverDevice {
  locked: boolean;
  platform?: DevicePlatform;
  boundAt?: number;
  lastUsedAt?: number;
}

export async function describeDevice(driverId: string): Promise<DriverDevice> {
  const data = (await getDoc(doc(db, DEVICES, driverId.trim()))).data();
  return data
    ? { locked: true, platform: data.platform, boundAt: data.boundAt, lastUsedAt: data.lastUsedAt }
    : { locked: false };
}

/**
 * Free an ID for a new device. The old device is signed out and stops receiving
 * job notifications.
 */
export async function resetDevice(rawId: string): Promise<void> {
  const driverId = rawId.trim();
  if (!isDriverId(driverId)) throw new LoginError("Driver not found.", 404);
  await deleteAccount(driverId);
  await deleteDoc(doc(db, DEVICES, driverId));
  // A phone that is signed out can no longer say it is online
  await takeDriverOffline(driverId).catch((e) => console.warn("Live records could not be cleared:", e));
  const driver = doc(db, "drivers", driverId);
  if ((await getDoc(driver)).exists()) await setDoc(driver, { expoPushToken: "" }, { merge: true });
}
