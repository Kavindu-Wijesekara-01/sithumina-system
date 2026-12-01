"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Lorry } from "@/lib/mock-lorries";
import { sanitizeCoord } from "@/lib/sri-lanka-routes";
import { destinationOf, LiveRoute } from "./LiveRoute";

interface DedicatedLorryRouteMapProps {
  lorry: Lorry;
  className?: string;
  height?: number | string;
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
}

// Fits the lorry and its destination into view when the map opens
function FrameRoute({ from, to }: { from: [number, number]; to: [number, number] | null }) {
  const map = useMap();
  const framed = useRef("");

  useEffect(() => {
    const key = to ? to.join(",") : "none";
    if (framed.current === key) return;
    const timer = setTimeout(() => {
      try {
        map.invalidateSize();
        if (to) map.fitBounds([from, to], { padding: [45, 45], maxZoom: 13 });
        else map.setView(from, 12);
        framed.current = key;
      } catch {}
    }, 150);
    return () => clearTimeout(timer);
  }, [from, to, map]);

  return null;
}

// Custom Map Zoom Controls placed safely below the close button
function CustomMapZoomControls({
  onToggleFullscreen,
  isFullscreen,
}: {
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
}) {
  const map = useMap();
  const controlsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (controlsRef.current) {
      L.DomEvent.disableClickPropagation(controlsRef.current);
      L.DomEvent.disableScrollPropagation(controlsRef.current);
    }
  }, []);

  return (
    <div
      ref={controlsRef}
      className="absolute top-14 right-3.5 z-[1000] flex flex-col gap-1.5 pointer-events-auto shadow-md"
      onMouseDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          map.zoomIn();
        }}
        className="w-8 h-8 rounded-xl bg-white/95 hover:bg-white text-[#26231B] border border-[#E7E2D0] flex items-center justify-center font-black text-lg shadow-sm cursor-pointer active:scale-95 transition-all select-none backdrop-blur-sm"
        title="Zoom In"
        aria-label="Zoom In"
      >
        +
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          map.zoomOut();
        }}
        className="w-8 h-8 rounded-xl bg-white/95 hover:bg-white text-[#26231B] border border-[#E7E2D0] flex items-center justify-center font-black text-lg shadow-sm cursor-pointer active:scale-95 transition-all select-none backdrop-blur-sm"
        title="Zoom Out"
        aria-label="Zoom Out"
      >
        −
      </button>
      {onToggleFullscreen && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFullscreen();
          }}
          className="w-8 h-8 rounded-xl bg-white/95 hover:bg-white text-[#26231B] border border-[#E7E2D0] flex items-center justify-center font-black text-xs shadow-sm cursor-pointer active:scale-95 transition-all select-none backdrop-blur-sm"
          title={isFullscreen ? "Exit Fullscreen" : "Fullscreen Map"}
          aria-label={isFullscreen ? "Exit Fullscreen" : "Fullscreen Map"}
        >
          {isFullscreen ? (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/>
            </svg>
          ) : (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
            </svg>
          )}
        </button>
      )}
    </div>
  );
}

export const DedicatedLorryRouteMap: React.FC<DedicatedLorryRouteMapProps> = ({
  lorry,
  className = "",
  height = 240,
  onToggleFullscreen,
  isFullscreen = false,
}) => {
  const currentCoords = useMemo<[number, number]>(
    () => sanitizeCoord([Number(lorry?.lat), Number(lorry?.lng)], [6.9271, 79.8612]),
    [lorry?.lat, lorry?.lng]
  );
  const destination = destinationOf(lorry);

  const lorryIcon = useMemo(() => {
    return L.divIcon({
      className: "dedicated-lorry-marker",
      html: `
        <div style="position:relative;display:flex;flex-direction:column;align-items:center;cursor:pointer;">
          <div style="position:absolute;top:0;width:38px;height:38px;border-radius:50%;background:rgba(255,194,14,0.4);animation:pu 1.8s infinite;"></div>
          <div style="position:relative;z-index:2;display:flex;align-items:center;justify-content:center;width:34px;height:34px;background:#FFC20E;border:2.5px solid #26231B;border-radius:50%;box-shadow:0 3px 10px rgba(0,0,0,0.35);">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#26231B" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13"/><polygon points="16,8 20,8 23,11 23,16 16,16 16,8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>
          </div>
          <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:5px solid #26231B;margin-top:-1px;"></div>
        </div>
      `,
      iconSize: [38, 42],
      iconAnchor: [19, 39],
      popupAnchor: [0, -40],
    });
  }, []);

  return (
    <div
      className={`relative w-full overflow-hidden bg-[#F7F5EE] select-none ${className}`}
      style={{ height }}
    >
      <MapContainer
        center={currentCoords}
        zoom={9}
        scrollWheelZoom={true}
        doubleClickZoom={true}
        touchZoom={true}
        attributionControl={false}
        zoomControl={false}
        className="w-full h-full z-0"
        style={{ background: "#F7F5EE" }}
      >
        <TileLayer
          attribution=""
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <CustomMapZoomControls onToggleFullscreen={onToggleFullscreen} isFullscreen={isFullscreen} />
        <FrameRoute from={currentCoords} to={destination} />
        <LiveRoute lorry={lorry} selected />

        {/* Live Current Lorry Marker */}
        <Marker position={currentCoords} icon={lorryIcon}>
          <Popup>
            <div className="p-1 font-sans text-xs">
              <b className="text-sm font-bold text-[#26231B]">{lorry?.plate}</b>
              <div className="text-[#6F6A5A] mt-0.5">Route: {lorry?.route}</div>
              {lorry?.speedKmH !== undefined && (
                <div className="text-[#1E9E5A] font-bold mt-1">
                  Speed: {Math.round(lorry.speedKmH)} km/h
                </div>
              )}
            </div>
          </Popup>
        </Marker>
      </MapContainer>

      {/* Floating Live Telemetry Badge (Top Left) */}
      <div className="absolute top-3 left-3 z-[1000] bg-[#26231B]/90 backdrop-blur-md text-[#FFFFFF] text-[11px] font-bold px-3 py-1.5 rounded-full shadow-lg flex items-center gap-2 border border-white/10 pointer-events-none">
        <span className="w-2.5 h-2.5 rounded-full bg-[#1E9E5A] animate-pulse"></span>
        <span className="tracking-wide">
          {lorry?.availabilityMode === "standby" ? "PARKED AT STAND" : "LIVE ROUTE TRACKING"}
        </span>
      </div>
    </div>
  );
};
