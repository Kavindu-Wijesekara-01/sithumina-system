/**
 * How search results are named, and how far typed text can be trusted to mean a
 * result. Pure code, no network.
 */
import type { PlaceSuggestion, ResolvedPlace } from "./geo-places";

export interface Candidate {
  name: string;
  /** Surrounding places, nearest first. */
  context: string[];
  lat: number;
  lng: number;
  /** OpenStreetMap category and type, e.g. place/village or highway/bus_stop. */
  key: string;
  value: string;
}

/** Words that say what a place is, rather than which one it is. */
const GENERIC = new Set(["junction", "jn", "junc", "handiya", "town", "city", "the", "near", "sri", "lanka", "no", "number", "district"]);
const JUNCTION = new Set(["junction", "jn", "junc", "handiya"]);

/** One spelling for the usual ways of writing Sinhala names in English. */
function sound(word: string): string {
  return word
    .replace(/th/g, "t")
    .replace(/dh/g, "d")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/w/g, "v")
    .replace(/(.)\1+/g, "$1");
}

const words = (text: string) =>
  String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}/]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);

/** The words that identify a place. House numbers and postcodes are left out. */
export function significantWords(text: string): string[] {
  return words(text)
    .filter((w) => !GENERIC.has(w) && !/^\d+[a-z]?(\/\d+[a-z]?)*$/.test(w))
    .map(sound);
}

export const hasSinhala = (text: string) => /[඀-෿]/.test(text);

const clean = (v: unknown) =>
  String(v || "")
    .replace(/\s+(District|DS Division|Province)$/i, "")
    .trim();

/** A Photon GeoJSON feature, or null when it is outside Sri Lanka or unnamed. */
export function photonCandidate(feature: unknown): Candidate | null {
  const f = feature as { properties?: Record<string, unknown>; geometry?: { coordinates?: number[] } };
  const p = f?.properties || {};
  const [lng, lat] = f?.geometry?.coordinates || [];
  if (String(p.countrycode || "").toUpperCase() !== "LK" || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const street = clean(p.street);
  const name = clean(p.name) || [clean(p.housenumber), street].filter(Boolean).join(" ");
  if (!name) return null;
  const context = [street, p.locality, p.district, p.city, p.county, p.state].map(clean).filter(Boolean);
  return { name, context, lat, lng, key: String(p.osm_key || ""), value: String(p.osm_value || "") };
}

/** A Nominatim jsonv2 result with address details. */
export function nominatimCandidate(result: unknown): Candidate | null {
  const r = result as Record<string, unknown> & { address?: Record<string, unknown> };
  const lat = Number(r?.lat);
  const lng = Number(r?.lon);
  const parts = String(r?.display_name || "").split(",").map(clean);
  const name = clean(r?.name) || parts[0];
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const context = parts.slice(1).filter((part) => part && !/^\d+$/.test(part) && part !== "Sri Lanka");
  return { name, context, lat, lng, key: String(r.category || ""), value: String(r.type || "") };
}

/** "Pinhena Junction, Kottawa, Colombo": the name, its town, then its district. */
export function candidateLabel(c: Candidate): { label: string; context: string } {
  const seen = new Set([sound(c.name.toLowerCase())]);
  const around = c.context.filter((part) => {
    // Roads help tell places apart but make poor addresses; provinces say too little
    if (/\b(road|mawatha|street|lane|province)\b/i.test(part)) return false;
    const key = sound(part.toLowerCase());
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const province = /^(Western|Central|Southern|Northern|Eastern|North Western|North Central|Uva|Sabaragamuwa)$/i;
  const places = around.filter((part) => !province.test(part));
  const short = places.length > 2 ? [places[0], places[places.length - 1]] : places;
  return { label: [c.name, ...short].join(", "), context: c.context.slice(0, 4).join(", ") };
}

export function toSuggestions(candidates: Candidate[], max = 8): PlaceSuggestion[] {
  const result: PlaceSuggestion[] = [];
  const seen: Array<{ label: string; lat: number; lng: number }> = [];
  for (const c of candidates) {
    const { label, context } = candidateLabel(c);
    // The same station, stop and platform are one place to a customer
    if (seen.some((s) => s.label === label && distanceKm(s, c) < 1)) continue;
    seen.push({ label, lat: c.lat, lng: c.lng });
    result.push({ id: `${c.lat.toFixed(5)},${c.lng.toFixed(5)},${result.length}`, label, name: c.name, context, lat: c.lat, lng: c.lng });
    if (result.length >= max) break;
  }
  return result;
}

function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = (a.lat - b.lat) * 111;
  const dLng = (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dLat, dLng);
}

const rank = (c: Candidate) => (c.key === "place" ? 0 : c.key === "junction" ? 1 : c.key === "highway" ? 2 : 3);

/** How prominent a settlement is: a town outranks a hamlet of the same name. */
const size = (c: Candidate) =>
  c.key !== "place" ? 0 : /^(city|town)$/.test(c.value) ? 2 : /^(village|suburb)$/.test(c.value) ? 1 : 0;

/** Does the text name this result? Its first part must be the result's own name. */
function matches(text: string, c: Candidate): boolean {
  const all = significantWords(text);
  const first = significantWords(text.split(",").find((part) => significantWords(part).length > 0) || "");
  if (first.length === 0) return false;
  const name = new Set(significantWords(c.name));
  const everything = new Set([...name, ...c.context.flatMap(significantWords)]);
  if (!first.every((w) => name.has(w)) || !all.every((w) => everything.has(w))) return false;
  // "Morawaka junction" is not satisfied by the town of Morawaka
  const wantsJunction = words(text).some((w) => JUNCTION.has(w));
  return !wantsJunction || c.value === "bus_stop" || c.key === "junction" || words(c.name).some((w) => JUNCTION.has(w));
}

const sameName = (a: string, b: string) => significantWords(a).join(" ") === significantWords(b).join(" ");

/**
 * The result that typed text means, or null if none clearly does. It is not
 * exact when several places apart from each other share that name.
 */
export function pickGeocode(text: string, candidates: Candidate[]): ResolvedPlace | null {
  const wanted = text.split(",").find((part) => significantWords(part).length > 0) || text;
  const found = candidates
    .filter((c) => matches(text, c))
    .map((c, order) => ({ c, order, named: sameName(wanted, c.name) ? 0 : 1 }))
    .sort((a, b) => a.named - b.named || rank(a.c) - rank(b.c) || size(b.c) - size(a.c) || a.order - b.order);
  const best = found[0];
  if (!best) return null;
  // A part of a longer name ("Temple" for "Sri Nandharama Temple") proves little
  const ambiguous = found.some(
    (o) =>
      o.named === best.named &&
      (best.named === 1 || (rank(o.c) === rank(best.c) && size(o.c) >= size(best.c) - 1)) &&
      distanceKm(o.c, best.c) > 3
  );
  return { label: candidateLabel(best.c).label, lat: best.c.lat, lng: best.c.lng, exact: !ambiguous };
}

/** Simpler versions of text that matched nothing, ending with the town alone. */
export function relaxedQueries(text: string): string[] {
  const strip = (value: string) =>
    value
      .split(/\s+/)
      .filter((w) => !GENERIC.has(w.toLowerCase().replace(/[^a-z]/g, "")) && !/^(no\.?)?\d+[a-z]?([/-]\d+[a-z]?)*,?$/i.test(w))
      .join(" ")
      .trim();
  const parts = text.split(",").map((p) => p.trim()).filter(Boolean);
  const tries = [strip(text)];
  for (let i = 1; i < parts.length; i++) tries.push(strip(parts.slice(i).join(", ")));
  const unique = tries.filter((q, i) => q.length >= 2 && q.toLowerCase() !== text.trim().toLowerCase() && tries.indexOf(q) === i);
  return unique.slice(0, 3);
}
