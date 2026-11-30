/**
 * Place search and geocoding for Sri Lanka. Server only.
 *
 *  - GOOGLE_MAPS_API_KEY set: Google Places (New) and the Geocoding API.
 *  - Otherwise, and whenever Google fails: OpenStreetMap through Photon, which is
 *    built for search-as-you-type. Nominatim is used only to geocode finished
 *    text (its usage policy forbids autocomplete), at most once a second.
 *  - If neither answers: the built-in list of towns.
 *
 * Optional settings: PHOTON_URL and NOMINATIM_URL (own or paid servers),
 * GEOCODER_USER_AGENT (how requests identify themselves to those services).
 */
import { SINHALA_CITIES, SRI_LANKA_CITIES, resolveLocationCoordinates } from "./sri-lanka-routes";
import { validPoint, type PlaceSuggestion, type ResolvedPlace } from "./geo-places";
import {
  candidateLabel,
  hasSinhala,
  nominatimCandidate,
  photonCandidate,
  pickGeocode,
  relaxedQueries,
  significantWords,
  toSuggestions,
  type Candidate,
} from "./place-match";

export const MAX_QUERY_LENGTH = 160;
// The free services often take several seconds to answer
const REQUEST_MS = 9000;
const GEOCODE_BUDGET_MS = 11000;
/** Saving a booking waits less; a missing position is looked up again at dispatch. */
export const SAVE_BUDGET_MS = 6000;

const setting = (name: string, fallback = "") => process.env[name]?.trim() || fallback;
const googleKey = () => setting("GOOGLE_MAPS_API_KEY");

const tidy = (text: unknown) => String(text || "").replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_LENGTH);

async function fetchJson(url: string, deadline: number, init: RequestInit = {}): Promise<unknown> {
  const wait = Math.min(REQUEST_MS, deadline - Date.now());
  if (wait <= 0) throw new Error("Geocoding took too long");
  const res = await fetch(url, {
    ...init,
    headers: { "User-Agent": setting("GEOCODER_USER_AGENT", "lorry-booking-geocoder/1.0"), Accept: "application/json", ...init.headers },
    signal: AbortSignal.timeout(wait),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Geocoder answered HTTP ${res.status}`);
  return res.json();
}

/* ---------------------------------------------------------------- Caching */

const cache = new Map<string, { until: number; value: unknown }>();

/** Remembers answers for an hour. Failures are never remembered. */
async function cached<T>(key: string, work: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value as T;
  const value = await work();
  cache.delete(key);
  cache.set(key, { until: Date.now() + 3_600_000, value });
  if (cache.size > 500) cache.delete(cache.keys().next().value as string);
  return value;
}

/* ----------------------------------------------------------- OpenStreetMap */

// After two failures in a row Photon is left alone briefly, so nobody waits on a dead service
let photonFailures = 0;
let photonRestsUntil = 0;

async function askPhoton(path: string, deadline: number): Promise<{ features?: unknown[] }> {
  if (Date.now() < photonRestsUntil) throw new Error("Photon is not answering");
  try {
    const data = await fetchJson(`${setting("PHOTON_URL", "https://photon.komoot.io")}${path}`, deadline);
    photonFailures = 0;
    return data as { features?: unknown[] };
  } catch (e) {
    if (++photonFailures >= 2) photonRestsUntil = Date.now() + 30_000;
    throw e;
  }
}

async function photonSearch(q: string, deadline: number): Promise<Candidate[]> {
  return cached(`photon:${q.toLowerCase()}`, async () => {
    const params = new URLSearchParams({ q, limit: "10", lang: "en", countrycode: "LK" });
    const data = await askPhoton(`/api/?${params}`, deadline);
    return (data.features || []).map(photonCandidate).filter((c): c is Candidate => Boolean(c));
  });
}

let nominatimFreeAt = 0;

async function nominatimSearch(q: string, deadline: number): Promise<Candidate[]> {
  return cached(`nominatim:${q.toLowerCase()}`, async () => {
    const start = Math.max(Date.now(), nominatimFreeAt);
    if (start >= deadline) throw new Error("Geocoding took too long");
    nominatimFreeAt = start + 1100;
    await new Promise((done) => setTimeout(done, start - Date.now()));
    const params = new URLSearchParams({
      q, format: "jsonv2", countrycodes: "lk", limit: "6", addressdetails: "1", "accept-language": "en",
    });
    const data = (await fetchJson(
      `${setting("NOMINATIM_URL", "https://nominatim.openstreetmap.org")}/search?${params}`,
      deadline
    )) as unknown[];
    return (Array.isArray(data) ? data : []).map(nominatimCandidate).filter((c): c is Candidate => Boolean(c));
  });
}

/* ------------------------------------------------------- Built-in town list */

const title = (key: string) => key.charAt(0).toUpperCase() + key.slice(1);

/** Used for Sinhala typing, which the free services cannot search, and when offline. */
function localSuggestions(q: string, max = 6): PlaceSuggestion[] {
  const sinhala = hasSinhala(q);
  const needle = sinhala ? q : q.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (needle.length < 2) return [];
  return Object.entries(sinhala ? SINHALA_CITIES : SRI_LANKA_CITIES)
    .filter(([name]) => name.startsWith(needle))
    .slice(0, max)
    .map(([name, [lat, lng]]) => ({
      id: `local:${name}`, label: sinhala ? name : title(name), name: sinhala ? name : title(name), context: "Town", lat, lng,
    }));
}

/* ------------------------------------------------------------------ Google */

interface GooglePrediction {
  placePrediction?: {
    placeId?: string;
    text?: { text?: string };
    structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } };
  };
}

const shortAddress = (address: string) => address.replace(/,?\s*Sri Lanka$/i, "").trim();

async function googleSuggest(q: string, session: string, deadline: number): Promise<PlaceSuggestion[]> {
  const data = (await fetchJson("https://places.googleapis.com/v1/places:autocomplete", deadline, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": googleKey() },
    body: JSON.stringify({ input: q, includedRegionCodes: ["lk"], ...(session ? { sessionToken: session } : {}) }),
  })) as { suggestions?: GooglePrediction[] };
  return (data.suggestions || []).flatMap((s) => {
    const p = s.placePrediction;
    const full = shortAddress(p?.text?.text || "");
    if (!p?.placeId || !full) return [];
    return [{
      id: p.placeId,
      placeId: p.placeId,
      label: full,
      name: p.structuredFormat?.mainText?.text || full,
      context: shortAddress(p.structuredFormat?.secondaryText?.text || ""),
    }];
  });
}

async function googleGeocodeRequest(params: Record<string, string>, deadline: number) {
  const query = new URLSearchParams({ ...params, key: googleKey() });
  const data = (await fetchJson(`https://maps.googleapis.com/maps/api/geocode/json?${query}`, deadline)) as {
    status?: string;
    results?: Array<{
      formatted_address?: string;
      partial_match?: boolean;
      types?: string[];
      geometry?: { location?: { lat?: number; lng?: number } };
    }>;
  };
  if (data.status !== "OK" && data.status !== "ZERO_RESULTS") throw new Error(`Google geocoding: ${data.status}`);
  return data.results || [];
}

async function googleGeocode(text: string, deadline: number): Promise<ResolvedPlace | null> {
  const [best, second] = await googleGeocodeRequest({ address: text, components: "country:LK", region: "lk" }, deadline);
  // An unmatched address comes back as the country itself
  if (!best || best.types?.includes("country")) return null;
  const point = validPoint(best.geometry?.location?.lat, best.geometry?.location?.lng);
  if (!point) return null;
  return { ...point, label: shortAddress(best.formatted_address || text), exact: !best.partial_match && !second };
}

/* ------------------------------------------------------------------- Public */

/** Autocomplete suggestions while somebody is typing. */
export async function suggestPlaces(query: string, session = ""): Promise<PlaceSuggestion[]> {
  const q = tidy(query);
  if (q.length < 2) return [];
  const deadline = Date.now() + GEOCODE_BUDGET_MS;
  if (googleKey()) {
    try {
      return await googleSuggest(q, session, deadline);
    } catch (e) {
      console.warn("Google place search failed, using OpenStreetMap:", e);
    }
  }
  // The free services do not search Sinhala names
  if (hasSinhala(q)) return localSuggestions(q);
  try {
    let found = await photonSearch(q, deadline);
    // "Morawaka junction" finds other junctions only; add what the place name finds
    const wanted = significantWords(q);
    const named = found.some((c) => wanted.every((w) => significantWords(c.name).some((n) => n.startsWith(w))));
    const [simpler] = relaxedQueries(q);
    if (!named && simpler) found = [...(await photonSearch(simpler, deadline)), ...found];
    return toSuggestions(found);
  } catch (e) {
    console.warn("Place search failed, using the town list:", e);
    const listed = localSuggestions(q);
    // With nothing to offer, say the search is down rather than "no matches"
    if (listed.length === 0) throw e;
    return listed;
  }
}

/**
 * Where finished text points to, or null. `exact` is false when only a
 * surrounding town, or one of several places of that name, could be matched.
 */
export async function geocodeText(text: string, budgetMs = GEOCODE_BUDGET_MS): Promise<ResolvedPlace | null> {
  const q = tidy(text);
  if (q.length < 3) return null;
  const deadline = Date.now() + budgetMs;
  const attempt = async <T>(work: () => Promise<T>): Promise<T | null> => {
    try {
      return await work();
    } catch (e) {
      console.warn("Geocoding attempt failed:", e);
      return null;
    }
  };

  if (googleKey()) {
    const found = await attempt(() => cached(`google:${q.toLowerCase()}`, () => googleGeocode(q, deadline)));
    if (found) return found;
  }
  if (!hasSinhala(q)) {
    // Simpler forms of an address are searched alongside, so a slow service leaves time for them
    const forms = relaxedQueries(q);
    const simpler = forms.map((query) => attempt(async () => pickGeocode(query, await photonSearch(query, deadline))));
    // Both services are asked at once; the first exact answer wins
    const asked = [photonSearch, nominatimSearch].map((search) =>
      attempt(async () => pickGeocode(q, await search(q, deadline)))
    );
    const exact = await Promise.any(
      asked.map(async (answer) => {
        const found = await answer;
        if (!found?.exact) throw new Error("not exact");
        return found;
      })
    ).catch(() => null);
    if (exact) return exact;
    const rough = (await Promise.all(asked)).find(Boolean);
    if (rough) return rough;
    // The shortest form, usually the town, can also be asked of Nominatim
    const town = forms.at(-1);
    const near =
      (await Promise.all(simpler)).find(Boolean) ||
      (town ? await attempt(async () => pickGeocode(town, await nominatimSearch(town, Math.max(deadline, Date.now() + 2500)))) : null);
    if (near) return { ...near, exact: false };
  }
  const town = resolveLocationCoordinates(q);
  return town ? { label: q, lat: town[0], lng: town[1], exact: false } : null;
}

/** The position of a Google suggestion. */
export async function placeById(placeId: string, session = ""): Promise<ResolvedPlace | null> {
  if (!googleKey() || !/^[\w-]{5,400}$/.test(placeId)) return null;
  const query = session ? `?${new URLSearchParams({ sessionToken: session })}` : "";
  const data = (await fetchJson(`https://places.googleapis.com/v1/places/${placeId}${query}`, Date.now() + REQUEST_MS, {
    headers: { "X-Goog-Api-Key": googleKey(), "X-Goog-FieldMask": "location,formattedAddress,displayName" },
  })) as { location?: { latitude?: number; longitude?: number }; formattedAddress?: string; displayName?: { text?: string } };
  const point = validPoint(data.location?.latitude, data.location?.longitude);
  if (!point) return null;
  return { ...point, label: shortAddress(data.formattedAddress || data.displayName?.text || ""), exact: true };
}

/** A readable name for a GPS fix or pin. The coordinates are kept as given. */
export async function reversePlace(lat: number, lng: number): Promise<ResolvedPlace | null> {
  const point = validPoint(lat, lng);
  if (!point) return null;
  const deadline = Date.now() + GEOCODE_BUDGET_MS;
  try {
    if (googleKey()) {
      const results = await googleGeocodeRequest({ latlng: `${point.lat},${point.lng}` }, deadline);
      // Plus codes ("6RV2+9X Galle") mean nothing to a customer
      const best = results.find((r) => !r.types?.includes("plus_code"));
      if (best?.formatted_address) return { ...point, label: shortAddress(best.formatted_address), exact: true };
    } else {
      const params = new URLSearchParams({ lat: String(point.lat), lon: String(point.lng), lang: "en" });
      const data = await askPhoton(`/reverse?${params}`, deadline);
      const found = data.features?.length ? photonCandidate(data.features[0]) : null;
      if (found) return { ...point, label: candidateLabel(found).label, exact: true };
    }
  } catch (e) {
    console.warn("Reverse geocoding failed:", e);
  }
  return null;
}
