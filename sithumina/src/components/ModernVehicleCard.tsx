"use client";

import { busFeatures, isBus, tidySize, tidyWeight, vehicleName } from "@/lib/vehicle-text";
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
  if (isBus(lorry)) return "/vehicles/coaster-bus-v2.webp";
  if (txt.includes("maximo") && txt.includes("tent")) return "/vehicles/maximo-tent.webp";
  if (txt.includes("maximo")) return "/vehicles/maximo-box.webp";
  if (txt.includes("bolero") || txt.includes("bollero")) return "/vehicles/bolero-box.webp";
  if (txt.includes("batta") || txt.includes("dimo") || txt.includes("tata ace")) return "/vehicles/dimo-batta.webp";
  if (txt.includes("leyland") || txt.includes("laylend") || txt.includes("layland")) {
    if (txt.includes("power door") || txt.includes("ll-6225") || txt.includes("14.5")) {
      return "/vehicles/leyland-power-door-v2.webp";
    }
    if (txt.includes("large") || txt.includes("lp-4688")) return "/vehicles/leyland-large.webp";
    return "/vehicles/leyland-box.webp";
  }
  if (txt.includes("jac")) return "/vehicles/jac-box.webp";
  if (txt.includes("20ft") || txt.includes("20 ft") || txt.includes("20 ton") || txt.includes("20t")) {
    return "/vehicles/heavy-20ft-box-v2.webp";
  }
  if (txt.includes("17.5") || txt.includes("17ft") || txt.includes("17 ft") || txt.includes("hino")) {
    return "/vehicles/hino-box-17ft.webp";
  }
  return "/vehicles/isuzu-box-14ft.webp";
}

export interface ModernVehicleCardProps {
  lorry: Lorry;
  locale: string;
  priority?: boolean;
  onSelect: (lorry: Lorry) => void;
  onBook: (lorry: Lorry) => void;
}

export function ModernVehicleCard({ lorry, locale, priority = false, onSelect, onBook }: ModernVehicleCardProps) {
  const en = locale === "en";
  const isAvailable = lorry.isAvailable !== false;
  const name = vehicleName(lorry.vehicleType || (en ? "Lorry" : "ලොරිය"), lorry.plate);
  const specs = isBus(lorry)
    ? busFeatures(lorry, locale)
    : [tidyWeight(lorry.maxWeight), tidySize(lorry.capacity)].filter(Boolean);

  return (
    <article className="flex h-full min-w-0 flex-col">
      {/* The cutout has no background: it stands on the card and rises above its top edge */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={getCutoutImageForLorry(lorry)}
        alt=""
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={priority ? "high" : "auto"}
        className={`pointer-events-none relative z-10 -mx-[3%] aspect-[900/576] w-[106%] max-w-none object-contain ${isAvailable ? "" : "opacity-60"}`}
      />
      {/* Margin and padding are shares of the card's width, like the picture's height */}
      <div className="ui-card relative -mt-[42%] flex flex-1 flex-col !rounded-[22px] px-3 pb-3 pt-[43%] lg:px-4 lg:pb-4">
        <div className="min-w-0 flex-1">
          <h2 className="ui-title line-clamp-2 !text-[19px] !leading-[1.15] lg:!text-[23px]">
            {/* The whole card opens the details; only Book sits above this link */}
            <button
              type="button"
              onClick={() => onSelect(lorry)}
              aria-label={`${name} ${lorry.plate}, ${en ? "details" : "විස්තර"}`}
              className="cursor-pointer border-0 bg-transparent p-0 text-left text-inherit [font:inherit] after:absolute after:inset-0 after:content-['']"
            >
              {name}
            </button>
          </h2>
          <p className="m-0 truncate text-[12.5px] text-[#6F6A5A]">{lorry.plate}</p>
          {specs.map((spec) => (
            <p key={spec} className="m-0 truncate text-[13px] font-semibold text-[#26231B]">
              {spec}
            </p>
          ))}
        </div>
        <button
          type="button"
          disabled={!isAvailable}
          onClick={() => onBook(lorry)}
          className="relative z-10 mt-2.5 h-9 w-full cursor-pointer rounded-[11px] border-0 bg-[#FFC20E] px-2 text-[13px] font-bold text-[#1D1B16] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[#ECEAE3] disabled:text-[#6F6A5A]"
        >
          {isAvailable ? (en ? "Book" : "වෙන්කරන්න") : en ? "Busy" : "කාර්යබහුල"}
        </button>
      </div>
    </article>
  );
}
