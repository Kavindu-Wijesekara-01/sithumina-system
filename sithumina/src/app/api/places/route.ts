/**
 * Sri Lanka place search for the booking forms and the Driver App.
 *
 *   ?q=kosmod              suggestions while typing
 *   ?geocode=Kosmodara     position of finished text
 *   ?placeId=...           position of a Google suggestion
 *   ?lat=6.29&lng=80.56    name of a GPS fix
 *
 * Public, because visitors book without signing in, so each caller is limited.
 */
import { NextResponse } from "next/server";
import { MAX_QUERY_LENGTH, geocodeText, placeById, reversePlace, suggestPlaces } from "@/lib/geocoder";

const PER_MINUTE = 150;
const callers = new Map<string, { count: number; resetAt: number }>();

/** Counted per server instance: enough to stop one caller using up the quota. */
function allowed(request: Request): boolean {
  const key =
    request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const now = Date.now();
  if (callers.size > 5000) callers.clear();
  const entry = callers.get(key);
  if (!entry || entry.resetAt <= now) {
    callers.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= PER_MINUTE;
}

export async function GET(request: Request) {
  if (!allowed(request)) {
    return NextResponse.json({ success: false, error: "Too many searches. Please wait a moment." }, { status: 429 });
  }
  const params = new URL(request.url).searchParams;
  const q = params.get("q");
  const text = params.get("geocode");
  const placeId = params.get("placeId");
  const session = (params.get("session") || "").replace(/[^\w-]/g, "").slice(0, 36);
  if ((q || text || "").length > MAX_QUERY_LENGTH) {
    return NextResponse.json({ success: false, error: "That search is too long." }, { status: 400 });
  }
  try {
    if (q !== null) {
      return NextResponse.json({ success: true, suggestions: await suggestPlaces(q, session) });
    }
    if (text !== null) {
      return NextResponse.json({ success: true, place: await geocodeText(text) });
    }
    if (placeId) {
      return NextResponse.json({ success: true, place: await placeById(placeId, session) });
    }
    if (params.has("lat") && params.has("lng")) {
      return NextResponse.json({
        success: true,
        place: await reversePlace(Number(params.get("lat")), Number(params.get("lng"))),
      });
    }
    return NextResponse.json({ success: false, error: "Nothing to search for." }, { status: 400 });
  } catch (e) {
    console.warn("Place lookup failed:", e);
    return NextResponse.json({ success: false, error: "Location search is unavailable." }, { status: 502 });
  }
}
