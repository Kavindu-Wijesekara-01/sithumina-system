"use client";

import React from "react";
import type { Lorry } from "@/lib/mock-lorries";

export const PLACEHOLDER_VEHICLE_IMAGE = "/vehicles/isuzu-box-14ft.webp";

export function getLorryBaseCity(lorry: Lorry): string {
  const rec = lorry as Lorry & { baseCity?: string; baseLocation?: string };
  const isOutside = Boolean(rec.isOutsideLorry || rec.ownershipType === "outside");
  if (isOutside) {
    return rec.baseCity || rec.baseLocation || lorry.route || "Registered Base";
  }
  return rec.startLocation || "Kiribathgoda";
}

export function getVehicleImages(lorry: Lorry): string[] {
  const list: string[] = [];
  if (Array.isArray(lorry.images) && lorry.images.length > 0) {
    list.push(
      ...lorry.images.filter(
        (img) => typeof img === "string" && Boolean(img) && !img.startsWith("/img")
      )
    );
  } else if (lorry.imageUrl && typeof lorry.imageUrl === "string" && !lorry.imageUrl.startsWith("/img")) {
    list.push(lorry.imageUrl);
  }
  return list;
}

/** Matches every fleet vehicle type to its realistic background-removed studio cutout. */
export function getCutoutImageForLorry(
  lorry: Pick<Lorry, "vehicleType" | "plate" | "capacity" | "maxWeight">
): string {
  const txt = `${lorry.vehicleType || ""} ${lorry.capacity || ""} ${lorry.maxWeight || ""} ${lorry.plate || ""}`.toLowerCase();
  if (
    txt.includes("freezer") ||
    txt.includes("freeser") ||
    txt.includes("freesar") ||
    txt.includes("reefer") ||
    txt.includes("chiller") ||
    txt.includes("refrigerat") ||
    txt.includes("cool box") ||
    txt.includes("cold room")
  ) {
    return "/vehicles/freezer-box.webp";
  }
  if (txt.includes("maximo") && txt.includes("tent")) return "/vehicles/maximo-tent.webp";
  if (txt.includes("maximo")) return "/vehicles/maximo-box.webp";
  if (txt.includes("bolero") || txt.includes("bollero")) return "/vehicles/bolero-box.webp";
  if (txt.includes("batta") || txt.includes("dimo") || txt.includes("tata ace")) return "/vehicles/dimo-batta.webp";
  if (txt.includes("leyland") || txt.includes("laylend") || txt.includes("layland")) {
    if (txt.includes("power door") || txt.includes("ll-6225") || txt.includes("14.5")) {
      return "/vehicles/leyland-power-door.webp";
    }
    return "/vehicles/leyland-box.webp";
  }
  if (txt.includes("jac")) return "/vehicles/jac-box.webp";
  if (txt.includes("20ft") || txt.includes("20 ft") || txt.includes("20 ton") || txt.includes("20t")) {
    return "/vehicles/heavy-20ft-box.webp";
  }
  if (txt.includes("17.5") || txt.includes("17ft") || txt.includes("17 ft") || txt.includes("hino")) {
    return "/vehicles/hino-box-17ft.webp";
  }
  return "/vehicles/isuzu-box-14ft.webp";
}

export interface ModernVehicleCardProps {
  lorry: Lorry;
  locale: string;
  distanceKm?: number | null;
  priority?: boolean;
  onSelect: (lorry: Lorry) => void;
  onBook: (lorry: Lorry) => void;
}

export function ModernVehicleCard({
  lorry,
  locale,
  distanceKm,
  priority = false,
  onSelect,
  onBook,
}: ModernVehicleCardProps) {
  const cutoutSrc = getCutoutImageForLorry(lorry);
  const baseCity = getLorryBaseCity(lorry);
  const isAvailable = lorry.isAvailable !== false;

  return (
    <article
      className={`group flex flex-col h-full select-none ${
        isAvailable ? "" : "opacity-80"
      }`}
    >
      {/* UPPER FLOATING TRANSPARENT VEHICLE CUTOUT — overlaps cleanly across the top of the card */}
      <div
        onClick={() => onSelect(lorry)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect(lorry);
          }
        }}
        aria-label={`${lorry.vehicleType || "Fleet Lorry"} ${lorry.plate}`}
        className="relative z-10 px-1 sm:px-2 -mb-8 sm:-mb-11 cursor-pointer focus:outline-none"
      >
        <div className="relative h-[116px] sm:h-[158px] flex items-end justify-center">
          {/* Soft elliptical ground shadow beneath the floating tyres */}
          <div
            className="pointer-events-none absolute inset-x-4 sm:inset-x-7 bottom-1 h-3.5 rounded-full bg-[#1C1810]/22 blur-md transition-transform duration-300 group-hover:scale-105"
            aria-hidden="true"
          />
          <img
            src={cutoutSrc}
            alt={`${lorry.vehicleType || "Sithumina Lorry"} ${lorry.plate}`}
            loading="eager"
            decoding="async"
            fetchPriority={priority ? "high" : "auto"}
            className="relative z-10 max-h-full max-w-full w-auto h-full object-contain drop-shadow-[0_14px_18px_rgba(20,16,8,0.22)] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.04]"
          />
        </div>
      </div>

      {/* LOWER DETAILS CARD — tucked underneath the overlapping vehicle cutout */}
      <div className="relative z-0 flex-1 flex flex-col justify-between rounded-[20px] sm:rounded-[24px] bg-white border border-[#EAE4D3] pt-10 sm:pt-12 px-2.5 pb-2.5 sm:px-4 sm:pb-4 shadow-[0_6px_24px_rgba(38,35,27,0.06)] group-hover:shadow-[0_16px_34px_-10px_rgba(38,35,27,0.16)] group-hover:border-[#FFC20E]/80 transition-all duration-300">
        <div className="flex flex-col gap-1.5 sm:gap-2">
          {/* Header Row: Plate Pill + Availability */}
          <div className="flex items-center justify-between gap-1">
            <span className="font-mono text-[9.5px] sm:text-[11px] font-black px-1.5 sm:px-2 py-0.5 rounded-md bg-[#26231B] text-[#FFC20E] tracking-wide truncate max-w-[65%]">
              {lorry.plate}
            </span>

            {isAvailable ? (
              <span className="inline-flex items-center gap-1 text-[9.5px] sm:text-[11px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 rounded-full shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>{locale === "en" ? "Ready" : "ඇත"}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[9.5px] sm:text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded-full shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                <span>{locale === "en" ? "Busy" : "කාර්යබහුල"}</span>
              </span>
            )}
          </div>

          {/* Vehicle Model / Type Title */}
          <h3 className="text-[12.5px] sm:text-[15.5px] font-black text-[#26231B] leading-tight m-0 truncate">
            {lorry.vehicleType || "Lorry Fleet"}
          </h3>

          {/* Key Rental Specs Pills */}
          <div className="flex flex-col gap-1 text-[10.5px] sm:text-xs text-[#6F6A5A] bg-[#FAF8F2] rounded-xl p-1.5 sm:p-2 border border-[#F0ECE0]">
            {lorry.maxWeight && (
              <div className="flex items-center justify-between gap-1 truncate">
                <span className="text-[9.5px] sm:text-[11px] text-[#7D7765]">
                  {locale === "en" ? "Payload" : "ධාරිතාව"}
                </span>
                <span className="font-bold text-[#26231B] truncate">{lorry.maxWeight}</span>
              </div>
            )}
            {lorry.capacity && (
              <div className="flex items-center justify-between gap-1 truncate">
                <span className="text-[9.5px] sm:text-[11px] text-[#7D7765]">
                  {locale === "en" ? "Size" : "ප්‍රමාණය"}
                </span>
                <span className="font-semibold text-[#26231B] truncate">{lorry.capacity}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-1 truncate">
              <span className="text-[9.5px] sm:text-[11px] text-[#7D7765]">
                {locale === "en" ? "Base" : "නගරය"}
              </span>
              <span className="font-bold text-[#26231B] truncate">
                {baseCity}
                {typeof distanceKm === "number" ? ` · ${Math.round(distanceKm)}km` : ""}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Action Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2 mt-2.5 sm:mt-3 pt-2 border-t border-[#F2EFE5]">
          <button
            type="button"
            onClick={() => onSelect(lorry)}
            className="px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-[#F5F2E8] hover:bg-[#EAE4D3] text-[10.5px] sm:text-xs font-bold text-[#26231B] transition-colors cursor-pointer border-0 shrink-0"
          >
            {locale === "en" ? "Specs" : "විස්තර"}
          </button>
          {isAvailable ? (
            <button
              type="button"
              onClick={() => onBook(lorry)}
              className="flex-1 py-1.5 sm:py-2 px-2 rounded-xl bg-[#FFC20E] hover:bg-[#f0b400] active:scale-[0.98] text-[#26231B] text-[10.5px] sm:text-xs font-black border-0 cursor-pointer transition-all shadow-[0_3px_10px_rgba(255,194,14,0.3)] truncate"
            >
              {locale === "en" ? "Rent / Book" : "වෙන්කරන්න"}
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="flex-1 py-1.5 sm:py-2 px-2 rounded-xl bg-neutral-100 text-neutral-400 text-[10.5px] sm:text-xs font-bold border border-neutral-200 cursor-not-allowed truncate"
            >
              {locale === "en" ? "Unavailable" : "සේවයේ නැත"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
