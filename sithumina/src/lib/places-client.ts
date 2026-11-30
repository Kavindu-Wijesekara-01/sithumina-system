/** Browser calls to /api/places. A failed search never blocks typing or saving. */
import type { MapPoint, PlaceSuggestion, ResolvedPlace } from "./geo-places";

async function call<T>(params: Record<string, string>, signal?: AbortSignal): Promise<T | null> {
  try {
    const res = await fetch(`/api/places?${new URLSearchParams(params)}`, { signal });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Null when the search service could not be reached. */
export async function fetchSuggestions(q: string, session: string, signal?: AbortSignal): Promise<PlaceSuggestion[] | null> {
  const data = await call<{ suggestions?: PlaceSuggestion[] }>({ q, session }, signal);
  return data ? data.suggestions || [] : null;
}

export async function suggestionPoint(s: PlaceSuggestion, session: string): Promise<MapPoint | null> {
  if (typeof s.lat === "number" && typeof s.lng === "number") return { lat: s.lat, lng: s.lng, exact: true };
  if (!s.placeId) return null;
  const data = await call<{ place?: ResolvedPlace | null }>({ placeId: s.placeId, session });
  return data?.place ? { lat: data.place.lat, lng: data.place.lng, exact: true } : null;
}

export async function geocodePlace(text: string): Promise<ResolvedPlace | null> {
  return (await call<{ place?: ResolvedPlace | null }>({ geocode: text }))?.place || null;
}

export async function reverseGeocode(lat: number, lng: number): Promise<ResolvedPlace | null> {
  return (await call<{ place?: ResolvedPlace | null }>({ lat: String(lat), lng: String(lng) }))?.place || null;
}
