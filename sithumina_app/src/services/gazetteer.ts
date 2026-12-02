/**
 * Search over the phone's own list of Sri Lanka places (src/data/sri-lanka-places.ts):
 * towns, villages, divisions and landmarks. It answers at once and offline, and covers
 * what the online search does not reach when the service is slow or the signal is poor.
 *
 * Names are compared by sound, so the usual English spellings of Sinhala names match
 * each other (Kosmodara, Kosmodera; Wellawaya, Vellavaya).
 */
import { PLACE_DATA, PLACE_DISTRICTS, PLACE_LABELS } from "../data/sri-lanka-places";
import { SRI_LANKA_CITIES } from "../data/sri-lanka-cities";
import type { PlaceSuggestion } from "./geo-places";

interface Place {
  name: string;
  lat: number;
  lng: number;
  district: string;
  /** Town (c), division (d), part of a town (x), village (v) or a landmark (l). */
  kind: "c" | "d" | "x" | "v" | "l";
  landmark: string;
  /** The name as one run of letters, spelled by sound. */
  key: string;
  /** The same for each word of the name. */
  words: string[];
}

const JUNCTION = new Set(["junction", "jn", "junc", "handiya", "handiya"]);
const GENERIC = new Set(["the", "near", "town", "city", "road", "rd", "no"]);
const KIND_RANK: Record<Place["kind"], number> = { c: 0, d: 1, x: 2, v: 3, l: 4 };

/** One spelling for the usual ways of writing Sinhala names in English. */
function sound(word: string): string {
  return word
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/th/g, "t")
    .replace(/dh/g, "d")
    .replace(/aa/g, "a")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/w/g, "v")
    .replace(/z/g, "s")
    .replace(/(.)\1+/g, "$1");
}

const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);

let list: Place[] | null = null;

function places(): Place[] {
  if (list) return list;
  const result: Place[] = [];
  for (const line of PLACE_DATA.split("\n")) {
    const [name, lat, lng, district, code] = line.split("|");
    if (!name || !code) continue;
    const kind = code[0] === "L" ? "l" : (code as Place["kind"]);
    result.push({
      name,
      lat: Number(lat),
      lng: Number(lng),
      district: PLACE_DISTRICTS[Number(district)] || "",
      kind,
      landmark: kind === "l" ? PLACE_LABELS[Number(code.slice(1))] || "" : "",
      key: sound(name),
      words: wordsOf(name).map(sound).filter(Boolean),
    });
  }
  promoteKnownTowns(result);
  list = result;
  return result;
}

/**
 * The stored list says nothing of which place is the well-known one, so a place that
 * lies where the app's own town list puts a town of that name, or is the seat of a
 * division of that name, is ranked as a town. Obscure villages of the same name
 * (there are several Morawakas) then come after it.
 */
function promoteKnownTowns(all: Place[]): void {
  const towns = new Map<string, Array<{ lat: number; lng: number }>>();
  for (const city of SRI_LANKA_CITIES) {
    const key = sound(city.name);
    towns.set(key, [...(towns.get(key) || []), city]);
  }
  const divisions = new Set(
    all.filter((p) => p.kind === "d" && /\sDivision$/i.test(p.name)).map((p) => `${sound(p.name.replace(/\sDivision$/i, ""))}|${p.district}`)
  );
  for (const p of all) {
    if (p.kind !== "v" && p.kind !== "x") continue;
    const listed = towns.get(p.key);
    if ((listed && listed.some((t) => km(t, p) < 8)) || divisions.has(`${p.key}|${p.district}`)) p.kind = "c";
  }
}

const label = (p: Place) => (p.district && sound(p.district) !== p.key ? `${p.name}, ${p.district}` : p.name);

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180));

interface Parsed {
  /** What identifies the place, spelled by sound, as one run and as words. */
  key: string;
  words: string[];
  /** A district typed after a comma, spelled by sound. */
  district: string;
  junction: boolean;
}

function parse(text: string): Parsed | null {
  const [first = "", ...rest] = text.split(",");
  const typed = wordsOf(first);
  const junction = typed.some((w) => JUNCTION.has(w));
  const words = typed.filter((w) => !JUNCTION.has(w) && !GENERIC.has(w)).map(sound).filter(Boolean);
  const key = words.join("");
  if (key.length < 2) return null;
  const district = sound(rest.join(" "));
  return { key, words, district, junction };
}

/** How well a place matches: lower is better, null for no match. */
function score(p: Place, q: Parsed): number | null {
  if (p.key === q.key) return 0;
  if (p.key.startsWith(q.key)) return 1;
  // Every typed word starts a word of the name, in order ("pada" finds "Sri Pada")
  if (q.words.length > 0 && q.words.every((w) => p.words.some((n) => n.startsWith(w)))) return 2;
  if (q.key.length >= 4 && p.key.includes(q.key)) return 3;
  return null;
}

function ranked(q: Parsed): Array<{ place: Place; score: number }> {
  const found: Array<{ place: Place; score: number }> = [];
  for (const place of places()) {
    const s = score(place, q);
    if (s === null) continue;
    // A district typed after a comma narrows the places of that name
    if (q.district && !sound(place.district).startsWith(q.district)) continue;
    found.push({ place, score: s });
  }
  return found.sort(
    (a, b) =>
      a.score - b.score ||
      KIND_RANK[a.place.kind] - KIND_RANK[b.place.kind] ||
      a.place.key.length - b.place.key.length ||
      a.place.name.localeCompare(b.place.name)
  );
}

/**
 * Places that match what is being typed, best first. A word such as "junction" is
 * not part of any stored name, so "Morawaka junction" offers Morawaka itself.
 */
export function searchGazetteer(text: string, limit = 8): PlaceSuggestion[] {
  const q = parse(text);
  if (!q) return [];
  const suggestions: PlaceSuggestion[] = [];
  const chosen: Place[] = [];
  for (const { place } of ranked(q)) {
    // The same town listed as a division and a place is one result
    if (chosen.some((c) => c.key === place.key && km(c, place) < (c.district === place.district ? 8 : 3))) continue;
    chosen.push(place);
    suggestions.push({
      id: `gaz:${place.name}:${place.lat},${place.lng}`,
      label: label(place),
      name: place.name,
      context: place.landmark || (q.junction ? "Nearest listed place to the junction" : place.district ? `${place.district} District` : ""),
      lat: place.lat,
      lng: place.lng,
    });
    if (suggestions.length >= limit) break;
  }
  return suggestions;
}

/**
 * Where typed text points to, from the stored list. `exact` is false when several
 * places far apart share the name and the best known one was taken.
 */
export function gazetteerPoint(text: string): { lat: number; lng: number; exact: boolean } | null {
  const q = parse(text);
  if (!q) return null;
  const same = ranked(q).filter((r) => r.score === 0).map((r) => r.place);
  if (same.length === 0) return null;
  const best = same[0];
  const ambiguous = same.some((p) => KIND_RANK[p.kind] <= KIND_RANK[best.kind] && km(p, best) > 3);
  return { lat: best.lat, lng: best.lng, exact: !ambiguous && !q.junction };
}

/** For tests: how many places are stored. */
export const gazetteerSize = () => places().length;
