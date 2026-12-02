/**
 * Place search for the Driver App, through the website's /api/places (any
 * village, junction or landmark in Sri Lanka). The built-in town list is the
 * fallback when the phone is offline.
 */
import { apiFetch } from "../config/api";
import { resolveCityCoordinates } from "./database";
import type { MapPoint, PlaceSuggestion, ResolvedPlace } from "./geo-places";
import { gazetteerPoint } from "./gazetteer";

const places = async <T>(params: Record<string, string>): Promise<T | null> => {
  const query = Object.entries(params)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  // The server may need several seconds when the map services are slow
  const res = await apiFetch<T>(`/api/places?${query}`, {}, 15000);
  return res.success && res.data ? res.data : null;
};

/** Positions already chosen or found, by the text they belong to. */
const remembered = new Map<string, MapPoint>();
const key = (text: string) => text.trim().toLowerCase();

export function rememberPlace(label: string, point: MapPoint): void {
  if (label.trim()) remembered.set(key(label), point);
}

/** Null when the search service could not be reached. */
export async function searchPlaces(q: string, session: string): Promise<PlaceSuggestion[] | null> {
  const data = await places<{ suggestions?: PlaceSuggestion[] }>({ q, session });
  return data ? data.suggestions || [] : null;
}

export async function suggestionPoint(s: PlaceSuggestion, session: string): Promise<MapPoint | null> {
  if (typeof s.lat === "number" && typeof s.lng === "number") return { lat: s.lat, lng: s.lng, exact: true };
  if (!s.placeId) return null;
  const data = await places<{ place?: ResolvedPlace | null }>({ placeId: s.placeId, session });
  return data?.place ? { lat: data.place.lat, lng: data.place.lng, exact: true } : null;
}

export async function geocodePlace(text: string): Promise<ResolvedPlace | null> {
  return (await places<{ place?: ResolvedPlace | null }>({ geocode: text.trim() }))?.place || null;
}

/** The phone's own list, used only for a name that clearly means one place. */
function storedPoint(text: string): [number, number] | null {
  const found = gazetteerPoint(text);
  return found?.exact ? [found.lat, found.lng] : null;
}

/** A position known without asking the server: chosen earlier, a listed town or a stored place. */
export function knownPoint(text: string): [number, number] | null {
  const point = remembered.get(key(text));
  return point ? [point.lat, point.lng] : resolveCityCoordinates(text) || storedPoint(text);
}

/** Saves the rider's exact pin for the pickup or drop-off of their own job. */
export async function saveJobPin(
  dispatchId: string,
  end: "pickup" | "dropoff",
  place: { label: string; lat: number; lng: number }
): Promise<{ success: boolean; error?: string }> {
  const res = await apiFetch(
    "/api/trips/pin",
    { method: "POST", body: JSON.stringify({ dispatchId, end, lat: place.lat, lng: place.lng, label: place.label }) },
    15000
  );
  return { success: res.success, error: res.error };
}

/** The best position for typed text: chosen earlier, searched, then the town list. */
export async function locatePlace(text: string): Promise<[number, number] | null> {
  if (text.trim().length < 3) return knownPoint(text);
  const point = remembered.get(key(text));
  if (point) return [point.lat, point.lng];
  const found = await geocodePlace(text);
  if (found) {
    rememberPlace(text, found);
    return [found.lat, found.lng];
  }
  // Offline or not found online: the town list, then every stored place; a name shared
  // by several far-apart places still gets the best known one
  const stored = gazetteerPoint(text);
  return resolveCityCoordinates(text) || (stored ? [stored.lat, stored.lng] : null);
}
