/**
 * Whether the driver switched themselves online, remembered on the phone so it
 * survives closing and reopening the app.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

/** A stand listing needs no GPS and ends by itself, so a forgotten one clears. */
export const STANDBY_FOR_MS = 12 * 60 * 60 * 1000;

export interface Stand {
  place: string;
  lat: number;
  lng: number;
  until: number;
}

export type OnlinePreference =
  | { mode: "gps"; plate: string; /** Loaded rather than Empty. */ loaded?: boolean }
  | { mode: "standby"; plate: string; stand: Stand };

const key = (driverId: string) => `@sithumina_online_${driverId}`;

export async function loadOnlinePreference(driverId: string): Promise<OnlinePreference | null> {
  try {
    const raw = await AsyncStorage.getItem(key(driverId));
    const saved = raw ? (JSON.parse(raw) as OnlinePreference) : null;
    if (saved?.mode === "standby" && !(saved.stand?.until > Date.now())) return null;
    return saved?.mode === "gps" || saved?.mode === "standby" ? saved : null;
  } catch {
    return null;
  }
}

export async function saveOnlinePreference(driverId: string, preference: OnlinePreference | null): Promise<void> {
  try {
    if (preference) await AsyncStorage.setItem(key(driverId), JSON.stringify(preference));
    else await AsyncStorage.removeItem(key(driverId));
  } catch (e) {
    console.warn("Online setting could not be saved:", e);
  }
}
