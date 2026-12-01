import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { auth } from "../config/firebase";
import { updateLorryGpsLocation, type LorryGpsMetadata } from "./database";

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
let lastSentCoordinate: { lat: number; lng: number; time: number } | null = null;

/* ------------------------------------------------ What is being broadcast */

const CONTEXT_KEY = "@sithumina_live_tracking";
/** A broadcast older than this is not picked up again. */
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
    return context && Date.now() - context.at < RESUME_WITHIN_MS ? context : null;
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
  // The rules accept positions only from the signed-in driver
  if (!auth.currentUser) return;
  await updateLorryGpsLocation(
    context.lorryId, coord.latitude, coord.longitude, coord.heading, coord.speed, context.meta
  );
  await AsyncStorage.setItem(CONTEXT_KEY, JSON.stringify({ ...context, at: Date.now() })).catch(() => {});
}

/**
 * Request GPS Location permissions (Foreground & Background)
 */
export async function requestGpsPermissions(): Promise<boolean> {
  try {
    const { status: fgStatus } = await Location.requestForegroundPermissionsAsync();
    if (fgStatus !== "granted") {
      return false;
    }

    // Request background permission for persistent screen-off & during-calls tracking
    try {
      const { status: bgStatus } = await Location.requestBackgroundPermissionsAsync();
      if (bgStatus !== "granted") {
        console.log("Background location permission notice:", bgStatus);
      }
    } catch (bgErr) {
      console.warn("Background permission request notice:", bgErr);
    }

    return true;
  } catch (error) {
    console.error("Error requesting GPS permissions:", error);
    return false;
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
 * Calculate approximate distance in meters between two GPS coordinates
 */
function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/**
 * Filter and process location reading with satellite accuracy check and intelligent debounce.
 * Invoked by both foreground watcher and background task manager.
 */
async function processLocationReading(loc: Location.LocationObject): Promise<void> {
  if (!loc || !loc.coords) return;

  // Rough readings (> 50m) make the lorry jump, so they are skipped while good
  // ones arrive. After a quiet minute a rough one is better than disappearing.
  const accuracy = loc.coords.accuracy;
  if (typeof accuracy === "number" && accuracy > 50) {
    const quiet = !lastSentCoordinate || Date.now() - lastSentCoordinate.time >= 60_000;
    if (!quiet || accuracy > 500) return;
  }

  const lat = loc.coords.latitude;
  const lng = loc.coords.longitude;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

  const now = Date.now();
  const speedKmH = loc.coords.speed ? Math.max(0, loc.coords.speed * 3.6) : 0;

  // Intelligent debounce: Protects mobile data, battery life, and cloud database write quotas.
  // 1. If actively moving (distance >= 15m or speed > 5 km/h): stream update every ~8 seconds.
  // 2. If stationary / waiting in traffic (distance < 15m and speed <= 5 km/h): keep-alive heartbeat every 60 seconds.
  if (lastSentCoordinate) {
    const distMeters = calculateDistanceMeters(
      lastSentCoordinate.lat,
      lastSentCoordinate.lng,
      lat,
      lng
    );
    const elapsedSec = (now - lastSentCoordinate.time) / 1000;
    const isMoving = distMeters >= 15 || speedKmH > 5;

    if (isMoving && elapsedSec < 8) {
      return;
    }
    if (!isMoving && elapsedSec < 60) {
      return;
    }
  }

  lastSentCoordinate = { lat, lng, time: now };

  const coord: GpsCoordinate = {
    latitude: lat,
    longitude: lng,
    heading: loc.coords.heading ?? 0,
    speed: speedKmH,
    accuracy: loc.coords.accuracy,
    timestamp: loc.timestamp,
  };

  // Waiting keeps the background task alive until the position has been sent
  const send = activeLocationCallback || sendWithoutScreen;
  await Promise.race([
    Promise.resolve(send(coord)).catch((e) => console.warn("Position not sent:", e)),
    new Promise((done) => setTimeout(done, 10_000)),
  ]);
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
      if (data && data.locations && Array.isArray(data.locations)) {
        for (const loc of data.locations) {
          await processLocationReading(loc);
        }
      }
    }
  );
}

/**
 * Start continuous GPS position streaming with true real-time GPS accuracy.
 * Runs in Foreground and Background (during phone calls, WhatsApp, Google Maps, or screen locked)
 * via Android Foreground Service.
 */
export async function startGpsTracking(
  onLocationUpdate: LocationCallback
): Promise<boolean> {
  try {
    const hasPermission = await requestGpsPermissions();
    if (!hasPermission) return false;

    // Stop any existing tracking first
    stopGpsTracking();
    lastSentCoordinate = null;
    activeLocationCallback = onLocationUpdate;

    // 1. Start continuous Android Foreground Service & Background Location Tracking
    try {
      const isTaskRegistered = await TaskManager.isTaskRegisteredAsync(
        SITHUMINA_BACKGROUND_LOCATION_TASK
      );
      if (isTaskRegistered) {
        await Location.stopLocationUpdatesAsync(SITHUMINA_BACKGROUND_LOCATION_TASK).catch(() => {});
      }

      await Location.startLocationUpdatesAsync(SITHUMINA_BACKGROUND_LOCATION_TASK, {
        accuracy: Location.Accuracy.High,
        timeInterval: 3000, // sample every 3 seconds
        // A distance here would silence a parked lorry, which then leaves the map
        distanceInterval: 0,
        showsBackgroundLocationIndicator: true,
        pausesUpdatesAutomatically: false,
        activityType: Location.ActivityType.AutomotiveNavigation,
        foregroundService: {
          notificationTitle: "Sithumina Driver Live Tracking",
          notificationBody: "ගමන ක්‍රියාත්මකයි · GPS සජීවීව යාවත්කාලීන වේ.",
          notificationColor: "#FFC20E",
        },
      });
    } catch (bgError) {
      console.warn("Could not start background location updates, falling back to foreground watch:", bgError);
    }

    // 2. High accuracy Foreground Watcher for instant in-app reactivity
    try {
      locationSubscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 3000,
          distanceInterval: 5,
        },
        (loc) => {
          processLocationReading(loc);
        }
      );
    } catch (fgError) {
      console.warn("Foreground watchPositionAsync notice:", fgError);
    }

    return true;
  } catch (error) {
    console.error("Error starting GPS tracking:", error);
    return false;
  }
}

/**
 * Stop active GPS position tracking (both foreground and background service)
 */
export function stopGpsTracking(): void {
  activeLocationCallback = null;
  if (locationSubscription) {
    locationSubscription.remove();
    locationSubscription = null;
  }
  TaskManager.isTaskRegisteredAsync(SITHUMINA_BACKGROUND_LOCATION_TASK)
    .then((isRegistered) => {
      if (isRegistered) {
        Location.stopLocationUpdatesAsync(SITHUMINA_BACKGROUND_LOCATION_TASK).catch(() => {});
      }
    })
    .catch(() => {});
}
