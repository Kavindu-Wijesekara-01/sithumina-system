/**
 * The coordinates saved with a booking. Positions chosen in the form are kept;
 * a place that arrives as text only is geocoded here. Server only.
 */
import { bookingPoint, validPoint, type MapPoint, type TripEnd } from "./geo-places";
import { SAVE_BUDGET_MS, geocodeText } from "./geocoder";

/** Looking up a place must never stop a booking from being saved. */
export async function pointFor(text: unknown, lat?: unknown, lng?: unknown, pinned?: unknown): Promise<MapPoint | null> {
  const given = validPoint(lat, lng);
  if (given) return { ...given, exact: pinned === true };
  try {
    const found = await geocodeText(String(text || ""), SAVE_BUDGET_MS);
    return found ? { lat: found.lat, lng: found.lng, exact: found.exact } : null;
  } catch (e) {
    console.warn("Could not geocode a booking place:", e);
    return null;
  }
}

/**
 * The new position for one end of an edited booking, or undefined to leave it
 * alone: a sent position wins, a renamed place is looked up again, and an older
 * booking without a position gains one.
 */
export async function editedPoint(
  end: TripEnd,
  before: object,
  sent: { text?: string; lat?: unknown; lng?: unknown; pinned?: unknown }
): Promise<MapPoint | null | undefined> {
  const stored = before as Record<string, unknown>;
  const oldText = String((end === "pickup" ? stored.pickupCity : stored.deliveryCity) || "");
  const current = bookingPoint(before, end);
  if (validPoint(sent.lat, sent.lng)) {
    const next = await pointFor(sent.text, sent.lat, sent.lng, sent.pinned);
    const same = current && next && current.lat === next.lat && current.lng === next.lng && current.exact === next.exact;
    return same ? undefined : next;
  }
  const renamed = Boolean(sent.text && sent.text !== oldText);
  if (renamed) return pointFor(sent.text);
  if (current) return undefined;
  return (await pointFor(oldText)) || undefined;
}
