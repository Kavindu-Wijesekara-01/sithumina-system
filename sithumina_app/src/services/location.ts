import { Alert, Platform } from "react-native";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { auth } from "../config/firebase";
import { updateLorryGpsLocation, type LorryGpsMetadata } from "./database";
import { DEFER_FOR_MS, SAMPLE_EVERY_MS, decidePosition, type SentFix } from "./tracking-policy";

export interface GpsCoordinate {
  latitude: number;
  longitude: number;
  heading: number;
  speed: number;
  accuracy: number | null;
  timestamp: number;
}

export type LocationCallback = (coord: GpsCoordinate) => void | Promise<void>;

export const SITHUMINA_BACKGROUND_LOCATION_TASK = "SITHUMINA_BACKGROUND_LOCATION_TASK";

let locationSubscription: Location.LocationSubscription | null = null;
let activeLocationCallback: LocationCallback | null = null;
let lastSent: SentFix | null = null;
let pendingSend: Promise<unknown> = Promise.resolve();

/* ------------------------------------------------ What is being broadcast */

const CONTEXT_KEY = "@sithumina_live_tracking";
/** A booking trip's broadcast older than this is not picked up again. */
const RESUME_WITHIN_MS = 12 * 60 * 60 * 1000;

export interface TrackingContext {
  lorryId: string;
  meta: LorryGpsMetadata;
  /** Started by accepting a booking, so it ends with the booking. */
  auto: boolean;
  at: number;
}

/**
 * Remember the broadcast, so positions keep flowing if Android runs the location
 * task without the app's screen, and the app can resume after being reopened.
 */
export async function saveTrackingContext(context: Omit<TrackingContext, "at">): Promise<void> {
  // A position still in flight must not revive a broadcast that was stopped
  if (!activeLocationCallback) return;
  await AsyncStorage.setItem(CONTEXT_KEY, JSON.stringify({ ...context, at: Date.now() })).catch(() => {});
}

export async function loadTrackingContext(): Promise<TrackingContext | null> {
  try {
    const raw = await AsyncStorage.getItem(CONTEXT_KEY);
    const context = raw ? (JSON.parse(raw) as TrackingContext) : null;
    // A driver who went online by hand stays online until they switch off
    return context && (!context.auto || Date.now() - context.at < RESUME_WITHIN_MS) ? context : null;
  } catch {
    return null;
  }
}

export async function clearTrackingContext(): Promise<void> {
  await AsyncStorage.removeItem(CONTEXT_KEY).catch(() => {});
}

/** The location task running with no screen mounted: send the position itself. */
async function sendWithoutScreen(coord: GpsCoordinate): Promise<void> {
  const context = await loadTrackingContext();
  if (!context) return;
  await auth.authStateReady();
  // The rules accept positions only from the signed-in driver; signed out means stop
  if (!auth.currentUser) {
    await clearTrackingContext();
    await stopLocationTask();
    return;
  }
  await updateLorryGpsLocation(
    context.lorryId, coord.latitude, coord.longitude, coord.heading, coord.speed, context.meta
  );
  await AsyncStorage.setItem(CONTEXT_KEY, JSON.stringify({ ...context, at: Date.now() })).catch(() => {});
}

const ASKED_BACKGROUND_KEY = "@sithumina_asked_background_location";

/** Location while the app is in use. */
export async function requestGpsPermissions(): Promise<boolean> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    return status === "granted";
  } catch (error) {
    console.error("Error requesting GPS permissions:", error);
    return false;
  }
}

/**
 * "Allow all the time", asked once when the driver first goes online. Android
 * opens its settings page for this, so the reason is explained beforehand.
 * Tracking still starts if the driver says no.
 */
async function offerBackgroundPermission(): Promise<void> {
  try {
    if ((await Location.getBackgroundPermissionsAsync()).status === "granted") return;
    if (await AsyncStorage.getItem(ASKED_BACKGROUND_KEY)) return;
    await AsyncStorage.setItem(ASKED_BACKGROUND_KEY, "1");
    if (Platform.OS === "android") {
      const agreed = await new Promise<boolean>((answer) =>
        Alert.alert(
          "Stay visible with the phone locked",
          'Sithumina shares your location while you are online, even when the app is closed or the screen is off. On the next screen choose "Allow all the time".',
          [
            { text: "Not now", style: "cancel", onPress: () => answer(false) },
            { text: "Continue", onPress: () => answer(true) },
          ],
          { cancelable: true, onDismiss: () => answer(false) }
        )
      );
      if (!agreed) return;
    }
    await Location.requestBackgroundPermissionsAsync();
  } catch (e) {
    console.warn("Background permission request notice:", e);
  }
}

/**
 * Get current one-off GPS coordinate with maximum hardware satellite accuracy
 */
export async function getCurrentGpsPosition(): Promise<GpsCoordinate | null> {
  try {
    const hasPermission = await requestGpsPermissions();
    if (!hasPermission) return null;

    // 1. Check last known position for instant location (only if fresh)
    let candidate: GpsCoordinate | null = null;
    try {
      const lastKnown = await Location.getLastKnownPositionAsync({});
      if (lastKnown && lastKnown.coords && Number.isFinite(lastKnown.coords.latitude) && Number.isFinite(lastKnown.coords.longitude)) {
        const ageMs = Date.now() - (lastKnown.timestamp || 0);
        if (ageMs < 30_000) { // Only use if less than 30 seconds old
          candidate = {
            latitude: lastKnown.coords.latitude,
            longitude: lastKnown.coords.longitude,
            heading: lastKnown.coords.heading ?? 0,
            speed: lastKnown.coords.speed ? Math.max(0, lastKnown.coords.speed * 3.6) : 0,
            accuracy: lastKnown.coords.accuracy,
            timestamp: lastKnown.timestamp,
          };
        }
      }
    } catch {}

    // 2. Fetch fresh satellite GPS fix with high accuracy (5s timeout)
    try {
      const loc = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        new Promise<null>((_, reject) => setTimeout(() => reject(new Error("GPS_TIMEOUT")), 5000)),
      ]);

      if (loc && loc.coords && Number.isFinite(loc.coords.latitude) && Number.isFinite(loc.coords.longitude)) {
        return {
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
          heading: loc.coords.heading ?? 0,
          speed: loc.coords.speed ? Math.max(0, loc.coords.speed * 3.6) : 0,
          accuracy: loc.coords.accuracy,
          timestamp: loc.timestamp,
        };
      }
    } catch {
      // GPS timed out - return fresh candidate if available, otherwise null
    }

    return candidate;
  } catch (error) {
    console.warn("Error getting current GPS position:", error);
    return null;
  }
}

/**
 * One batch of readings from the location task (or the fallback watcher). Only
 * the newest matters: it is sent when the lorry has moved or a heartbeat is due.
 */
async function processLocationReading(loc: Location.LocationObject): Promise<void> {
  const lat = loc?.coords?.latitude;
  const lng = loc?.coords?.longitude;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

  const now = Date.now();
  const { accuracy, speed, heading } = loc.coords;
  const decision = decidePosition(lastSent, { lat, lng, accuracy, speed }, now);
  if (!decision.send) return;
  lastSent = { ...decision.position, at: now };

  const coord: GpsCoordinate = {
    latitude: decision.position.lat,
    longitude: decision.position.lng,
    heading: heading ?? 0,
    speed: decision.moving ? Math.max(0, (speed ?? 0) * 3.6) : 0,
    accuracy: decision.position.accuracy,
    timestamp: loc.timestamp,
  };

  // Waiting keeps the background task alive until the position has been sent
  const send = activeLocationCallback || sendWithoutScreen;
  pendingSend = Promise.race([
    Promise.resolve(send(coord)).catch((e) => console.warn("Position not sent:", e)),
    new Promise((done) => setTimeout(done, 10_000)),
  ]);
  await pendingSend;
}

// Register the Background Task at global module scope
if (!TaskManager.isTaskDefined(SITHUMINA_BACKGROUND_LOCATION_TASK)) {
  TaskManager.defineTask(
    SITHUMINA_BACKGROUND_LOCATION_TASK,
    async ({ data, error }: any) => {
      if (error) {
        console.warn("Background location task error:", error);
        return;
      }
      const latest = Array.isArray(data?.locations) ? data.locations[data.locations.length - 1] : null;
      if (latest) await processLocationReading(latest);
    }
  );
}

/**
 * Balanced accuracy uses Wi-Fi and mobile towers where it can, which costs far
 * less battery than constant satellite GPS. The distance filter stays at zero:
 * with one, Android sends a parked phone nothing and it would drop off the map.
 */
const TASK_OPTIONS: Location.LocationTaskOptions = {
  accuracy: Location.Accuracy.Balanced,
  timeInterval: SAMPLE_EVERY_MS,
  distanceInterval: 0,
  deferredUpdatesInterval: DEFER_FOR_MS,
  showsBackgroundLocationIndicator: true,
  pausesUpdatesAutomatically: false,
  activityType: Location.ActivityType.AutomotiveNavigation,
  foregroundService: {
    notificationTitle: "Sithumina: Online & Ready for Bookings",
    notificationBody: "Your lorry is shown to customers. Open the app to go offline.",
    notificationColor: "#FFC20E",
    // Swiping the app away leaves the driver online
    killServiceOnDestroy: false,
  },
};

const isTaskRunning = () =>
  Location.hasStartedLocationUpdatesAsync(SITHUMINA_BACKGROUND_LOCATION_TASK).catch(() => false);

async function stopLocationTask(): Promise<void> {
  if (await isTaskRunning()) {
    await Location.stopLocationUpdatesAsync(SITHUMINA_BACKGROUND_LOCATION_TASK).catch(() => {});
  }
}

/**
 * Start sharing the position, or hand a running broadcast to this screen. The
 * Android foreground service keeps it going with the screen locked or another
 * app open.
 */
export async function startGpsTracking(onLocationUpdate: LocationCallback): Promise<boolean> {
  try {
    if (!(await requestGpsPermissions())) return false;
    await offerBackgroundPermission();

    locationSubscription?.remove();
    locationSubscription = null;
    // A fresh start reports straight away
    if (!(await isTaskRunning())) lastSent = null;
    activeLocationCallback = onLocationUpdate;

    try {
      // Also restores the notification if Android restarted the task without it
      await Location.startLocationUpdatesAsync(SITHUMINA_BACKGROUND_LOCATION_TASK, TASK_OPTIONS);
      return true;
    } catch (taskError) {
      // Android refuses a restart from the background; a running task carries on
      if (await isTaskRunning()) return true;
      console.warn("Background location could not start, watching while the app is open:", taskError);
    }

    locationSubscription = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.Balanced, timeInterval: SAMPLE_EVERY_MS, distanceInterval: 0 },
      (loc) => {
        processLocationReading(loc);
      }
    );
    return true;
  } catch (error) {
    console.error("Error starting GPS tracking:", error);
    return false;
  }
}

/** The screen is closing. The broadcast carries on and sends for itself. */
export function detachGpsCallback(): void {
  activeLocationCallback = null;
  locationSubscription?.remove();
  locationSubscription = null;
}

/** Stop sharing. Resolves once a position already on its way has been sent. */
export async function stopGpsTracking(): Promise<void> {
  detachGpsCallback();
  await stopLocationTask();
  await pendingSend;
}
