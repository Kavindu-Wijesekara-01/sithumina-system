"use client";

/**
 * A place field that suggests any village, junction, street or landmark in Sri
 * Lanka. Typed text is always accepted; leaving the field looks up its position.
 */
import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from "react";
import type { MapPoint, PlaceSuggestion } from "@/lib/geo-places";
import { fetchSuggestions, geocodePlace, suggestionPoint } from "@/lib/places-client";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "onSelect"> & {
  value: string;
  onChange: (text: string) => void;
  /** The position saved with the text; cleared whenever the text is retyped. */
  point?: MapPoint | null;
  onPoint?: (point: MapPoint | null) => void;
  /** A suggestion was chosen and its position is known. */
  onChoose?: (label: string, point: MapPoint) => void;
  locale?: string;
  /** For search boxes, where nothing is saved. */
  hideStatus?: boolean;
};

const TEXT = {
  en: {
    exact: "Location found on the map",
    approx: "Approximate location only. Choose from the list or pin it on the map.",
    missing: "Not found on the map. Your text will still be saved.",
    searching: "Searching...",
    none: "No matches. You can use the place as typed.",
    offline: "Search is unavailable. You can use the place as typed.",
  },
  si: {
    exact: "ස්ථානය සිතියමේ හමු විය",
    approx: "ආසන්න ස්ථානයක් පමණි. ලැයිස්තුවෙන් තෝරන්න හෝ සිතියමේ ලකුණු කරන්න.",
    missing: "සිතියමේ හමු නොවීය. ඔබ ටයිප් කළ නම සුරැකේ.",
    searching: "සොයමින්...",
    none: "ගැලපෙන ස්ථාන නැත. ටයිප් කළ නම භාවිත කළ හැක.",
    offline: "සෙවීම දැනට නොමැත. ටයිප් කළ නම භාවිත කළ හැක.",
  },
};

const newSession = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));

export default function PlaceInput({
  value, onChange, point, onPoint, onChoose, locale = "en", hideStatus, onBlur, onFocus, onKeyDown, ...input
}: Props) {
  const words = TEXT[locale === "si" ? "si" : "en"];
  const listId = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<PlaceSuggestion[]>([]);
  const [active, setActive] = useState(-1);
  const [state, setState] = useState<"idle" | "searching" | "done" | "offline">("idle");
  const [missing, setMissing] = useState("");
  /** The text the field holds now, so that late answers can be dropped. */
  const latest = useRef(value);
  const session = useRef("");
  const choosing = useRef(false);

  useEffect(() => {
    latest.current = value;
  }, [value]);

  useEffect(() => {
    const q = (typed || "").trim();
    if (q.length < 2) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      setState("searching");
      session.current ||= newSession();
      const found = await fetchSuggestions(q, session.current, abort.signal);
      if (abort.signal.aborted) return;
      setItems(found || []);
      setActive(-1);
      setState(found ? "done" : "offline");
    }, 350);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [typed]);

  const choose = async (s: PlaceSuggestion) => {
    choosing.current = true;
    latest.current = s.label;
    setOpen(false);
    setTyped(null);
    setItems([]);
    setMissing("");
    onChange(s.label);
    onPoint?.(null);
    const found = await suggestionPoint(s, session.current);
    // A Google search ends with the chosen place
    session.current = "";
    choosing.current = false;
    if (!found || latest.current !== s.label) return;
    onPoint?.(found);
    onChoose?.(s.label, found);
  };

  const lookUpTyped = async () => {
    const text = latest.current.trim();
    if (!onPoint || point || choosing.current || text.length < 3) return;
    const found = await geocodePlace(text);
    if (latest.current.trim() !== text) return;
    if (found) onPoint({ lat: found.lat, lng: found.lng, exact: found.exact });
    else setMissing(text);
  };

  const showList = open && (typed || "").trim().length >= 2 && state !== "idle";
  const note = point
    ? point.exact ? words.exact : words.approx
    : missing && missing === value.trim() ? words.missing : "";

  return (
    <div className="relative">
      <input
        {...input}
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        onChange={(e) => {
          latest.current = e.target.value;
          onChange(e.target.value);
          onPoint?.(null);
          setTyped(e.target.value);
          setMissing("");
          setOpen(true);
          if (e.target.value.trim().length < 2) {
            setItems([]);
            setState("idle");
          }
        }}
        onFocus={(e) => {
          setOpen(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setOpen(false);
          void lookUpTyped();
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (!showList) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((i) => (items.length ? (Math.max(i, step > 0 ? -1 : 0) + step + items.length) % items.length : -1));
          } else if (e.key === "Enter" && items[active]) {
            e.preventDefault();
            void choose(items[active]);
          } else if (e.key === "Escape") {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />

      {showList && (
        <div className="absolute left-0 right-0 z-[1000] mt-1 overflow-hidden rounded-lg border border-gray-300 bg-white text-left shadow-lg">
          <ul id={listId} role="listbox" className="max-h-64 overflow-y-auto">
            {items.map((s, i) => (
              <li
                key={s.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                // Keeps focus in the field until the choice is made
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void choose(s)}
                onMouseEnter={() => setActive(i)}
                className={`cursor-pointer border-b border-gray-100 px-3 py-2 ${i === active ? "bg-amber-50" : ""}`}
              >
                <span className="block text-sm font-semibold text-gray-900">{s.name}</span>
                {s.context && <span className="block text-xs text-gray-600">{s.context}</span>}
              </li>
            ))}
          </ul>
          {items.length === 0 && (
            <p className="px-3 py-2 text-xs text-gray-600">
              {state === "searching" ? words.searching : state === "offline" ? words.offline : words.none}
            </p>
          )}
          {items.length > 0 && (
            <p className="bg-gray-50 px-3 py-1 text-right text-[10px] text-gray-500">
              {items.some((s) => s.placeId) ? "Powered by Google" : "Map data © OpenStreetMap contributors"}
            </p>
          )}
        </div>
      )}

      {note && !hideStatus && (
        <p
          data-place-status={point ? (point.exact ? "exact" : "approximate") : "missing"}
          className={`mt-1 text-xs font-medium ${point?.exact ? "text-emerald-700" : point ? "text-amber-700" : "text-gray-600"}`}
        >
          {note}
        </p>
      )}
    </div>
  );
}
