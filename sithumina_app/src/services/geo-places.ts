/**
 * Places in Sri Lanka: the shapes and rules shared by the booking forms, the
 * server and the Driver App.
 *
 * Pure code with no imports. Kept identical in the web (src/lib) and the app
 * (src/services) - change both together.
 */

export interface PlaceSuggestion {
  id: string;
  /** Short readable text saved on the booking, e.g. "Kosmodara, Matara". */
  label: string;
  name: string;
  context: string;
  lat?: number;
  lng?: number;
  /** Google results carry an ID; their position is looked up when chosen. */
  placeId?: string;
}

export interface MapPoint {
  lat: number;
  lng: number;
  /**
   * True for a map pin, GPS fix, chosen suggestion or full text match. False when
   * only the surrounding town, or one of several places of that name, was found.
   */
  exact: boolean;
}

export interface ResolvedPlace extends MapPoint {
  label: string;
}

export type TripEnd = "pickup" | "dropoff";

/** The coordinates of a point inside Sri Lanka, or null for anything else. */
export function validPoint(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  if (lat === null || lat === undefined || lat === "" || lng === null || lng === undefined || lng === "") return null;
  const a = Number(lat);
  const b = Number(lng);
  return Number.isFinite(a) && Number.isFinite(b) && a >= 5.7 && a <= 10.1 && b >= 79.3 && b <= 82.1
    ? { lat: a, lng: b }
    : null;
}

/** One end of a booking or dispatch document. Drop-off is stored as delivery* and dropoff*. */
export function bookingPoint(data: object | null | undefined, end: TripEnd): MapPoint | null {
  const d = (data || {}) as Record<string, unknown>;
  const point =
    end === "pickup"
      ? validPoint(d.pickupLat, d.pickupLng)
      : validPoint(d.deliveryLat, d.deliveryLng) || validPoint(d.dropoffLat, d.dropoffLng);
  if (!point) return null;
  const exact = end === "pickup" ? d.pickupPinned === true || d.pickupFromGps === true : d.dropoffPinned === true;
  return { ...point, exact };
}

/** The fields saved for both ends of a trip. */
export function coordinateFields(pickup: MapPoint | null | undefined, dropoff: MapPoint | null | undefined) {
  return { ...pickupFields(pickup), ...dropoffFields(dropoff) };
}

export function pickupFields(pickup: MapPoint | null | undefined) {
  return { pickupLat: pickup?.lat ?? null, pickupLng: pickup?.lng ?? null, pickupPinned: Boolean(pickup?.exact) };
}

export function dropoffFields(dropoff: MapPoint | null | undefined) {
  return {
    deliveryLat: dropoff?.lat ?? null,
    deliveryLng: dropoff?.lng ?? null,
    dropoffLat: dropoff?.lat ?? null,
    dropoffLng: dropoff?.lng ?? null,
    dropoffPinned: Boolean(dropoff?.exact),
  };
}

/**
 * Google Maps turn-by-turn links. An exact point is used as it is. Otherwise
 * Google searches the typed place, which beats steering to a town centre guess.
 */
export function navigationLinks(point: MapPoint | null | undefined, text: string): { app: string; web: string } {
  const name = String(text || "").trim();
  const useCoords = Boolean(point && (point.exact || !name));
  const destination = useCoords
    ? `${point!.lat},${point!.lng}`
    : encodeURIComponent(/sri lanka/i.test(name) ? name : `${name}, Sri Lanka`);
  return {
    app: `google.navigation:q=${destination}&mode=d`,
    web: `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving&dir_action=navigate`,
  };
}
