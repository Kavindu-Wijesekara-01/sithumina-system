"use client";

/**
 * Lets a customer drop an exact pickup or drop-off pin on a map: search a town or
 * village to jump near it, then tap the exact spot or drag the pin.
 */
import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap, Marker } from "leaflet";
import { resolveLocationCoordinates } from "@/lib/sri-lanka-routes";
import type { PlaceSuggestion } from "@/lib/geo-places";
import { fetchSuggestions, suggestionPoint } from "@/lib/places-client";

export interface Pin {
  lat: number;
  lng: number;
}

const SRI_LANKA: [number, number] = [7.8731, 80.7718];

export default function LocationPicker({
  label,
  address,
  pin,
  onChange,
  locale = "en",
  near,
  showStatus = true,
}: {
  label: string;
  /** Typed address, used to centre the map near the right town. */
  address: string;
  pin: Pin | null;
  onChange: (pin: Pin | null) => void;
  locale?: string;
  /** Position already found for the typed address. */
  near?: Pin | null;
  /** False where the field beside it already says what was found. */
  showStatus?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Pin | null>(pin);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const placeRef = useRef<((lat: number, lng: number) => void) | null>(null);
  /** The text set by choosing a result is not searched for again. */
  const chosenText = useRef("");
  const si = locale === "si";

  useEffect(() => {
    if (!open) return;
    let map: LeafletMap | null = null;
    let observer: ResizeObserver | null = null;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let cancelled = false;
    (async () => {
      try {
        const L = (await import("leaflet")).default;
        if (cancelled || !holder.current) return;
        const chosen = pin || near;
        const centre = chosen ? ([chosen.lat, chosen.lng] as [number, number]) : resolveLocationCoordinates(address);
        map = L.map(holder.current).setView(centre || SRI_LANKA, chosen ? 16 : centre ? 13 : 8);
        mapRef.current = map;
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: "&copy; OpenStreetMap contributors",
        }).addTo(map);
        const icon = L.divIcon({
          className: "",
          html: '<div style="width:22px;height:22px;border-radius:50%;background:#D93025;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.4)"></div>',
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });
        let marker: Marker | null = null;
        const place = (lat: number, lng: number) => {
          if (!map) return;
          if (marker) marker.setLatLng([lat, lng]);
          else {
            marker = L.marker([lat, lng], { icon, draggable: true }).addTo(map);
            marker.on("dragend", () => {
              const p = marker!.getLatLng();
              setDraft({ lat: p.lat, lng: p.lng });
            });
          }
          setDraft({ lat, lng });
        };
        placeRef.current = place;
        if (pin) place(pin.lat, pin.lng);
        map.on("click", (e) => place(e.latlng.lat, e.latlng.lng));

        // The dialog has just appeared, so the box may not have its size yet: measure again
        // straight away, a moment later, and whenever it changes
        const resize = () => map?.invalidateSize();
        resize();
        for (const ms of [50, 250, 700]) timers.push(setTimeout(resize, ms));
        if (typeof ResizeObserver !== "undefined") {
          observer = new ResizeObserver(resize);
          observer.observe(holder.current);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      observer?.disconnect();
      placeRef.current = null;
      mapRef.current = null;
      map?.remove();
    };
    // The map is built once per opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Suggestions for the search bar
  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2 || q === chosenText.current) {
      setFound([]);
      setSearching(false);
      return;
    }
    const control = new AbortController();
    setSearching(true);
    const timer = setTimeout(async () => {
      const items = await fetchSuggestions(q, "pin", control.signal);
      if (!control.signal.aborted) {
        setFound((items || []).slice(0, 6));
        setSearching(false);
      }
    }, 350);
    return () => {
      control.abort();
      clearTimeout(timer);
    };
  }, [query, open]);

  const jump = async (s: PlaceSuggestion) => {
    const p = await suggestionPoint(s, "pin");
    chosenText.current = s.label.trim();
    setFound([]);
    setSearching(false);
    setQuery(s.label);
    if (p && mapRef.current) mapRef.current.setView([p.lat, p.lng], 15);
  };

  /** The first match, when the customer presses Enter without choosing one. */
  const jumpToFirst = () => {
    if (found[0]) void jump(found[0]);
  };

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
      <button
        type="button"
        onClick={() => {
          setDraft(pin);
          setFailed(false);
          setQuery("");
          chosenText.current = "";
          setFound([]);
          setOpen(true);
        }}
        className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 font-semibold text-gray-800 cursor-pointer"
      >
        {pin ? (si ? "සිතියම් ලකුණ වෙනස් කරන්න" : "Change map pin") : si ? "සිතියමේ ලකුණු කරන්න" : "Pin on map"}
      </button>
      {pin && (
        <>
          {showStatus && (
            <span className="text-emerald-700 font-semibold">
              {si ? "ස්ථානය ලකුණු කර ඇත" : "Exact location pinned"}
            </span>
          )}
          <button type="button" onClick={() => onChange(null)} className="underline text-gray-500 cursor-pointer">
            {si ? "ඉවත් කරන්න" : "Remove"}
          </button>
        </>
      )}

      {open && (
        <div
          className="fixed inset-0 z-[100000] bg-black/60 flex items-center justify-center p-3 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={label}
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white p-4 flex flex-col gap-3 max-h-full overflow-y-auto">
            <div>
              <h2 className="text-base font-semibold text-gray-900">{label}</h2>
              <p className="text-xs text-gray-500">
                {si
                  ? "මුලින් නගරයක් හෝ ගමක් සොයන්න, ඉන්පසු නිවැරදි ස්ථානය මත ඔබන්න හෝ ලකුණ ඇදගෙන යන්න."
                  : "Search a town or village to jump near it, then tap the exact spot or drag the pin."}
              </p>
            </div>

            <div className="relative z-10">
              <input
                type="search"
                autoComplete="off"
                aria-label={si ? "නගරයක් හෝ ගමක් සොයන්න" : "Search a town or village"}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    jumpToFirst();
                  }
                }}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
              {found.length > 0 && (
                <ul className="absolute left-0 right-0 top-full z-[2000] mt-1 max-h-56 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                  {found.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => void jump(s)}
                        className="block w-full px-3 py-2 text-left text-sm text-gray-900 hover:bg-gray-100 cursor-pointer"
                      >
                        <span className="font-semibold">{s.name}</span>
                        {s.context ? <span className="block text-xs text-gray-500">{s.context}</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {searching && found.length === 0 && query.trim().length >= 2 && (
                <p className="mt-1 text-xs text-gray-500">{si ? "සොයමින්..." : "Searching..."}</p>
              )}
            </div>

            {failed ? (
              <p className="text-sm text-red-700">The map could not load. You can still type the address.</p>
            ) : (
              // An inline height, because the site's global .leaflet-container rule (height: 100%) would
              // otherwise beat a utility class and leave the map with no height at all
              <div
                ref={holder}
                data-pin-map
                className="relative isolate z-0 w-full rounded-xl border border-gray-200 overflow-hidden"
                style={{ height: "min(60vh, 420px)", minHeight: 320 }}
              />
            )}
            <p className="text-xs text-gray-600" aria-live="polite">
              {draft
                ? `${si ? "තෝරාගත් ස්ථානය" : "Chosen spot"}: ${draft.lat.toFixed(5)}, ${draft.lng.toFixed(5)}`
                : si
                  ? "ස්ථානයක් තවම ලකුණු කර නැත."
                  : "No spot chosen yet."}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm cursor-pointer">
                {si ? "අවලංගු කරන්න" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={!draft}
                onClick={() => {
                  onChange(draft);
                  setOpen(false);
                }}
                className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                {si ? "මෙම ස්ථානය තෝරන්න" : "Use this location"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
