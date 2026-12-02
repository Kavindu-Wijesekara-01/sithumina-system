/**
 * Full-screen map for pinning an exact spot: a road, a junction, a house in a
 * village. A search bar jumps the map near a town; the rider then pans and zooms
 * until the crosshair sits on the spot (or taps the spot), names it, and saves.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { WebView } from "react-native-webview";
import { BUNDLED_LEAFLET_CSS, BUNDLED_LEAFLET_JS } from "./leaflet-bundle";
import { searchCities } from "../data/sri-lanka-cities";
import { searchGazetteer } from "../services/gazetteer";
import { knownPoint, searchPlaces, suggestionPoint } from "../services/places";
import type { PlaceSuggestion } from "../services/geo-places";

export interface PinnedPlace {
  label: string;
  lat: number;
  lng: number;
}

interface Props {
  visible: boolean;
  title: string;
  /** The name typed so far, used as the label and to start the map near it. */
  label?: string;
  /** A spot already pinned or known. */
  point?: { lat: number; lng: number } | null;
  /** Where the rider is now, when nothing else is known. */
  near?: { lat: number; lng: number } | null;
  onSave: (place: PinnedPlace) => void;
  onClose: () => void;
}

const SRI_LANKA = { lat: 7.8731, lng: 80.7718 };
const inSriLanka = (p?: { lat: number; lng: number } | null) =>
  Boolean(p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.lat > 5.7 && p.lat < 10.1 && p.lng > 79.3 && p.lng < 82.1);

function mapHtml(lat: number, lng: number, zoom: number): string {
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>${BUNDLED_LEAFLET_CSS}
html,body,#map{margin:0;padding:0;width:100%;height:100%;background:#E8E4D8;}
#cross{position:absolute;left:50%;top:50%;width:34px;height:46px;margin-left:-17px;margin-top:-44px;z-index:1000;pointer-events:none;}
#dot{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:3px;background:#26231B;z-index:1000;pointer-events:none;}
</style>
<script>${BUNDLED_LEAFLET_JS}</script>
</head><body>
<div id="map"></div>
<svg id="cross" viewBox="0 0 34 46" aria-hidden="true"><path d="M17 1C8.2 1 1 8 1 16.7 1 28.5 17 45 17 45s16-16.5 16-28.3C33 8 25.8 1 17 1z" fill="#D7261E" stroke="#fff" stroke-width="2"/><circle cx="17" cy="16.5" r="5.5" fill="#fff"/></svg>
<div id="dot"></div>
<script>
  var map = L.map('map', { zoomControl: true, attributionControl: false, minZoom: 6, maxZoom: 20 }).setView([${lat}, ${lng}], ${zoom});
  window.pinMap = map;
  var tiles = L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', { subdomains: ['0','1','2','3'], maxZoom: 20 }).addTo(map);
  tiles.on('tileerror', function (e) {
    var t = e.tile;
    if (t && !t.getAttribute('data-osm')) {
      t.setAttribute('data-osm', '1');
      t.src = 'https://tile.openstreetmap.org/' + e.coords.z + '/' + e.coords.x + '/' + e.coords.y + '.png';
    }
  });
  function send(m) {
    var s = JSON.stringify(m);
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) window.ReactNativeWebView.postMessage(s);
    else if (window.parent && window.parent !== window) window.parent.postMessage(s, '*');
  }
  function tell() { var c = map.getCenter(); send({ type: 'center', lat: c.lat, lng: c.lng, zoom: map.getZoom() }); }
  map.on('moveend', tell);
  // Tapping a spot moves the pin there
  map.on('click', function (e) { map.panTo(e.latlng); });
  window.goTo = function (lat, lng, zoom) { map.setView([lat, lng], zoom || Math.max(map.getZoom(), 15)); };
  window.addEventListener('message', function (e) {
    var d = e.data;
    try { if (typeof d === 'string') d = JSON.parse(d); } catch (err) { return; }
    if (d && d.type === 'go') window.goTo(d.lat, d.lng, d.zoom);
  });
  setTimeout(function () { map.invalidateSize(); tell(); }, 300);
</script>
</body></html>`;
}

export default function PinMapModal({ visible, title, label = "", point, near, onSave, onClose }: Props) {
  const [name, setName] = useState(label);
  const [center, setCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [query, setQuery] = useState("");
  const [online, setOnline] = useState<{ query: string; items: PlaceSuggestion[] }>({ query: "", items: [] });
  const webRef = useRef<any>(null);
  const frameRef = useRef<any>(null);

  // Where the map opens: the pinned spot, the typed place, where the rider is, or the whole island
  const start = useMemo(() => {
    if (!visible) return null;
    if (inSriLanka(point)) return { ...point!, zoom: 16 };
    const typed = label.trim() ? knownPoint(label) : null;
    if (typed) return { lat: typed[0], lng: typed[1], zoom: 14 };
    if (inSriLanka(near)) return { ...near!, zoom: 15 };
    return { ...SRI_LANKA, zoom: 7 };
  }, [visible]);
  const html = useMemo(() => (start ? mapHtml(start.lat, start.lng, start.zoom) : ""), [start]);

  useEffect(() => {
    if (!visible) return;
    setName(label);
    setQuery("");
    setCenter(start ? { lat: start.lat, lng: start.lng } : null);
  }, [visible]);

  const receive = useCallback((raw: unknown) => {
    try {
      const data = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (data?.type === "center" && Number.isFinite(data.lat) && Number.isFinite(data.lng)) {
        setCenter({ lat: data.lat, lng: data.lng });
      }
    } catch {
      // Not a message from the map
    }
  }, []);

  // In the browser build the map is an iframe that posts to this window
  useEffect(() => {
    if (Platform.OS !== "web" || !visible) return;
    const listen = (e: MessageEvent) => {
      if (frameRef.current && e.source === frameRef.current.contentWindow) receive(e.data);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [visible, receive]);

  const goTo = (lat: number, lng: number, zoom = 15) => {
    if (Platform.OS === "web") frameRef.current?.contentWindow?.postMessage({ type: "go", lat, lng, zoom }, "*");
    else webRef.current?.injectJavaScript(`window.goTo(${lat}, ${lng}, ${zoom}); true;`);
    setCenter({ lat, lng });
  };

  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) return;
    let current = true;
    const timer = setTimeout(async () => {
      const items = await searchPlaces(q, `pin-${Date.now()}`);
      if (current && items) setOnline({ query: q, items });
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q]);

  const suggestions = useMemo<PlaceSuggestion[]>(() => {
    if (q.length < 2) return [];
    const listed = searchCities(q, 4).map((c) => ({
      id: `town:${c.name}`, label: c.name, name: c.name, context: c.sinhala, lat: c.lat, lng: c.lng,
    }));
    const all = [...(online.query === q ? online.items : []), ...listed, ...searchGazetteer(q, 6)];
    const out: PlaceSuggestion[] = [];
    for (const s of all) {
      if (!out.some((o) => o.label.toLowerCase() === s.label.toLowerCase())) out.push(s);
    }
    return out.slice(0, 6);
  }, [q, online]);

  const jump = async (s: PlaceSuggestion) => {
    Keyboard.dismiss();
    setQuery("");
    const p = await suggestionPoint(s, "");
    if (!p) return;
    goTo(p.lat, p.lng, 15);
    // The search only moves the map; the name is the rider's unless they have none yet
    if (!name.trim()) setName(s.label);
  };

  const save = () => {
    if (!center) return;
    const lat = Number(center.lat.toFixed(6));
    const lng = Number(center.lng.toFixed(6));
    onSave({ label: name.trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng });
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel="Cancel pin" style={styles.cancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchWrap}>
          <Text style={styles.searchLabel}>Jump to a town or area</Text>
          <TextInput
            style={styles.search}
            value={query}
            onChangeText={setQuery}
            accessibilityLabel="Search a town or area"
            autoCorrect={false}
            autoCapitalize="words"
          />
          {suggestions.length > 0 ? (
            <ScrollView style={styles.results} keyboardShouldPersistTaps="always">
              {suggestions.map((s) => (
                <TouchableOpacity key={s.id} style={styles.result} onPress={() => jump(s)} accessibilityRole="button">
                  <Text style={styles.resultName}>{s.label}</Text>
                  {s.context ? <Text style={styles.resultContext}>{s.context}</Text> : null}
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : null}
        </View>

        <View style={styles.mapWrap}>
          {visible && html ? (
            Platform.OS === "web" ? (
              /* @ts-ignore: the browser build renders the map in an iframe */
              <iframe ref={frameRef} title="Pin map" srcDoc={html} style={{ width: "100%", height: "100%", border: "none" }} />
            ) : (
              <WebView
                ref={webRef}
                originWhitelist={["*"]}
                source={{ html, baseUrl: "https://tile.openstreetmap.org" }}
                onMessage={(e) => receive(e.nativeEvent.data)}
                javaScriptEnabled
                domStorageEnabled
                style={{ flex: 1 }}
              />
            )
          ) : null}
        </View>

        <View style={styles.panel}>
          <Text style={styles.hint}>Move the map until the pin sits on the exact spot, or tap the spot.</Text>
          <Text style={styles.fieldLabel}>Name of this place</Text>
          <TextInput
            style={styles.nameInput}
            value={name}
            onChangeText={setName}
            accessibilityLabel="Pinned place name"
            autoCapitalize="words"
          />
          <Text style={styles.coords} accessibilityLabel="Pinned coordinates">
            {center ? `${center.lat.toFixed(5)}, ${center.lng.toFixed(5)}` : "Finding the map..."}
          </Text>
          <View style={styles.actions}>
            {inSriLanka(near) ? (
              <TouchableOpacity style={styles.secondary} onPress={() => goTo(near!.lat, near!.lng, 17)} accessibilityRole="button">
                <Text style={styles.secondaryText}>My Location</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[styles.primary, !center && { opacity: 0.5 }]}
              onPress={save}
              disabled={!center}
              accessibilityRole="button"
              accessibilityLabel="Save & Exit"
            >
              <Text style={styles.primaryText}>Save & Exit</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FAF8F3" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 10,
    backgroundColor: "#26231B",
  },
  title: { flex: 1, color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  cancel: { paddingVertical: 6, paddingHorizontal: 10 },
  cancelText: { color: "#FFC20E", fontWeight: "800", fontSize: 14 },
  searchWrap: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6, backgroundColor: "#FAF8F3", zIndex: 10 },
  searchLabel: { fontSize: 12, fontWeight: "800", color: "#26231B", marginBottom: 4 },
  search: {
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E7E2D0",
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14.5,
    color: "#26231B",
  },
  results: { maxHeight: 220, marginTop: 4, backgroundColor: "#FFFFFF", borderRadius: 10, borderWidth: 1, borderColor: "#E7E2D0" },
  result: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E7E2D0" },
  resultName: { fontSize: 14, fontWeight: "700", color: "#26231B" },
  resultContext: { fontSize: 12, color: "#6F6A5A", marginTop: 2 },
  mapWrap: { flex: 1, minHeight: 240, backgroundColor: "#E8E4D8" },
  panel: { padding: 14, gap: 6, backgroundColor: "#FFFFFF", borderTopWidth: 1, borderTopColor: "#E7E2D0" },
  hint: { fontSize: 12, color: "#6F6A5A" },
  fieldLabel: { fontSize: 12, fontWeight: "800", color: "#26231B", marginTop: 4 },
  nameInput: {
    backgroundColor: "#F4F2EA",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E7E2D0",
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14.5,
    color: "#26231B",
  },
  coords: { fontSize: 12, color: "#6F6A5A", fontVariant: ["tabular-nums"] },
  actions: { flexDirection: "row", gap: 10, marginTop: 6 },
  secondary: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#26231B",
    paddingVertical: 13,
    alignItems: "center",
  },
  secondaryText: { color: "#26231B", fontWeight: "800", fontSize: 14 },
  primary: { flex: 2, borderRadius: 12, backgroundColor: "#FFC20E", paddingVertical: 13, alignItems: "center" },
  primaryText: { color: "#26231B", fontWeight: "900", fontSize: 15 },
});
