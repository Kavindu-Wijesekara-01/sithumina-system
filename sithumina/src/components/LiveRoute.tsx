"use client";

import React, { useEffect, useState } from "react";
import { Marker, Polyline, Popup } from "react-leaflet";
import L from "leaflet";
import { Lorry } from "@/lib/mock-lorries";
import { isValidCoord, resolveLocationCoordinates } from "@/lib/sri-lanka-routes";

type Point = [number, number];

/** Where the driver said they are heading, if anywhere. */
export function destinationOf(lorry: Lorry): Point | null {
  const name = (lorry.endLocation || "").trim();
  if (!name) return null;
  const saved: Point = [Number(lorry.endLat), Number(lorry.endLng)];
  if (isValidCoord(saved)) return saved;
  const known = resolveLocationCoordinates(name);
  return known && isValidCoord(known) ? known : null;
}

const gap = (a: Point, b: Point) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

// Road lines already fetched; shared by every map on the page
const roads = new Map<string, Point[]>();

/** The road to the destination. Fetched again only after the lorry has moved well away. */
function useRoad(from: Point, via: Point[], to: Point | null): Point[] | null {
  const stops = to ? [...via, to].map((p) => `${p[1].toFixed(4)},${p[0].toFixed(4)}`).join(";") : "";
  // About 11 km squares
  const key = to ? `${from[0].toFixed(1)},${from[1].toFixed(1)}>${stops}` : "";
  const [road, setRoad] = useState<{ stops: string; line: Point[] } | null>(null);

  useEffect(() => {
    if (!key || roads.has(key)) return;
    let current = true;
    fetch(`/api/routing?points=${encodeURIComponent(`${from[1].toFixed(5)},${from[0].toFixed(5)};${stops}`)}`)
      .then((res) => res.json())
      .then((json) => {
        if (!json.success || !Array.isArray(json.polyline) || json.polyline.length < 2) return;
        roads.set(key, json.polyline);
        if (current) setRoad({ stops, line: json.polyline });
      })
      .catch(() => {});
    return () => {
      current = false;
    };
    // The key already covers the position and the stops
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // While a new square is being fetched, the last line to the same stops stays
  return roads.get(key) || (road && road.stops === stops ? road.line : null);
}

const destinationIcon = L.divIcon({
  className: "destination-pin",
  html: `<svg width="26" height="34" viewBox="0 0 26 34"><path d="M13 1C6.4 1 1 6.3 1 12.9 1 21.5 13 33 13 33s12-11.5 12-20.1C25 6.3 19.6 1 13 1z" fill="#D9381E" stroke="#FFFFFF" stroke-width="2"/><circle cx="13" cy="13" r="4.5" fill="#FFFFFF"/></svg>`,
  iconSize: [26, 34],
  iconAnchor: [13, 33],
  popupAnchor: [0, -30],
});

/**
 * A dashed line from the lorry to its destination, and a pin there. The lorry's
 * starting point is not marked, and nothing is drawn without a destination.
 */
export function LiveRoute({ lorry, selected = false }: { lorry: Lorry; selected?: boolean }) {
  const at: Point = [Number(lorry.lat), Number(lorry.lng)];
  const to = destinationOf(lorry);
  // Towns on the way that are still ahead
  const via: Point[] = to
    ? (lorry.viaWaypoints || [])
        .map((w): Point => [Number(w.lat), Number(w.lng)])
        .filter((p) => isValidCoord(p) && gap(p, to) < gap(at, to))
    : [];
  const road = useRoad(at, via, to);
  if (!to || !isValidCoord(at)) return null;

  let line: Point[] = [at, ...via, to];
  if (road) {
    // Only the part of the road still ahead of the lorry
    let nearest = 0;
    road.forEach((p, i) => {
      if (gap(p, at) < gap(road[nearest], at)) nearest = i;
    });
    line = [at, ...road.slice(nearest + 1)];
    if (line.length < 2) line = [at, to];
  }

  return (
    <>
      <Polyline
        positions={line}
        pathOptions={{
          className: "live-route",
          color: "#26231B",
          weight: selected ? 4 : 3,
          dashArray: "6, 9",
          opacity: selected ? 0.95 : 0.7,
          lineCap: "round",
          lineJoin: "round",
          interactive: false,
        }}
      />
      <Marker position={to} icon={destinationIcon} title={`${lorry.plate} to ${lorry.endLocation}`}>
        <Popup>
          <div className="p-1 font-sans text-xs text-[#26231B]">
            <b>{lorry.plate}</b>
            <div>Destination: {lorry.endLocation}</div>
          </div>
        </Popup>
      </Marker>
    </>
  );
}
