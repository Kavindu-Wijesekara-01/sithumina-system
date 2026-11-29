/**
 * Riders and outside owners sign in with their ID alone; the server locks the ID
 * to this phone. The Admin signs in with an ID and password. The role comes from
 * claims set by the server, never from anything typed on the phone.
 */
import { signInWithCustomToken, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../config/firebase";
import { apiFetch } from "../config/api";
import { loginEmail } from "./identity";
import { resolveSafeLorryDocId, type DriverRecord } from "./database";

export interface AppSession {
  role: "admin" | "driver";
  driver?: DriverRecord;
}

/** Build the session for whoever is signed in. Throws with a readable message. */
export async function loadSession(): Promise<AppSession | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const { claims } = await user.getIdTokenResult();
  if (claims.role === "admin") return { role: "admin" };
  if (claims.role !== "driver") throw new Error("This account cannot use the Driver App.");

  const driverId = String(claims.driverId || "");
  const snap = await getDoc(doc(db, "drivers", driverId));
  if (!snap.exists() || snap.data().active === false) {
    throw new Error("This driver account is not active. Contact the office.");
  }
  const data = snap.data() as DriverRecord;
  return {
    role: "driver",
    driver: {
      ...data,
      id: snap.id,
      driverId,
      lorryId: resolveSafeLorryDocId(data.lorryId, data.plate, driverId),
    },
  };
}

/** Open the session for the account that just signed in, or sign it out again. */
async function openSession(allowed: AppSession["role"], refusal: string): Promise<AppSession> {
  try {
    const session = await loadSession();
    if (!session) throw new Error("Sign-in failed.");
    if (session.role !== allowed) throw new Error(refusal);
    return session;
  } catch (e) {
    await signOut(auth);
    throw e;
  }
}

const authProblem = (e: any, fallback: string) => {
  if (e?.code === "auth/network-request-failed") return new Error("No connection. Please try again.");
  if (e?.code === "auth/too-many-requests") return new Error("Too many attempts. Wait a few minutes.");
  return new Error(fallback);
};

const DEVICE_KEY = "@sithumina_device_key";

/** A random value that identifies this phone. Kept when the driver logs out. */
async function deviceKey(): Promise<string> {
  const saved = await AsyncStorage.getItem(DEVICE_KEY);
  if (saved) return saved;
  const bytes = await Crypto.getRandomBytesAsync(32);
  const key = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  await AsyncStorage.setItem(DEVICE_KEY, key);
  return key;
}

/** Riders and outside owners: the Driver ID alone. */
export async function signInDriver(driverId: string): Promise<AppSession> {
  const res = await apiFetch<{ token?: string }>(
    "/api/auth/driver-login",
    {
      method: "POST",
      body: JSON.stringify({ driverId: driverId.trim(), deviceKey: await deviceKey(), platform: Platform.OS }),
    },
    // The first request after a quiet period can take longer
    25000
  );
  const token = res.data?.token;
  if (!token) throw new Error(res.error || "Sign-in failed. Please try again.");
  try {
    await signInWithCustomToken(auth, token);
  } catch (e) {
    throw authProblem(e, "Sign-in failed. Please try again.");
  }
  return openSession("driver", "This account cannot use the Driver App.");
}

/** The Admin: ID and password. */
export async function signInAdmin(identifier: string, password: string): Promise<AppSession> {
  try {
    await signInWithEmailAndPassword(auth, loginEmail(identifier), password);
  } catch (e) {
    throw authProblem(e, "The ID or password is incorrect.");
  }
  return openSession("admin", "Riders and owners sign in with their ID only.");
}

export const endSession = () => signOut(auth);
