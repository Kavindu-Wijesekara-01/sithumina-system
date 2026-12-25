"use client";

import React from "react";
import type { Lorry } from "@/lib/mock-lorries";
import { busFeatures, busSeats, isBus, tidySize, tidyWeight, vehicleName } from "@/lib/vehicle-text";
import { getCutoutImageForLorry } from "./ModernVehicleCard";

interface HomeVehicleCardProps {
  lorry: Lorry;
  locale: string;
  onSelect: (lorry: Lorry) => void;
  onBook: (lorry: Lorry) => void;
}

const ICON = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  className: "h-[15px] w-[15px] flex-none",
  "aria-hidden": true,
} as const;

/** Seats, A/C and sound, in the order busFeatures lists them. */
const BUS_ICONS = [
  "M7 4v9h9M7 13v3h10v4M7 16v4",
  "M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9",
  "M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11",
];

export function HomeVehicleCard({ lorry, locale, onSelect, onBook }: HomeVehicleCardProps) {
  const en = locale === "en";
  const isAvailable = lorry.isAvailable !== false;
  const name = vehicleName(lorry.vehicleType || (en ? "Lorry" : "ලොරිය"), lorry.plate);
  const size = tidySize(lorry.capacity);
  const bus = isBus(lorry);

  return (
    <article className="flex min-w-0 flex-1 flex-col gap-3 rounded-[28px] bg-white p-4 shadow-[0_1px_2px_rgba(38,35,27,0.05),0_14px_32px_-18px_rgba(38,35,27,0.25)]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="ui-title line-clamp-2">
            {name}
          </h3>
          <p className="m-0 text-[13px] text-[#6F6A5A]">{lorry.plate}</p>
        </div>
        <span
          className={`flex-none rounded-full px-2.5 py-1 text-[12px] font-semibold ${
            isAvailable ? "bg-[#DCF3E5] text-[#0B6B41]" : "bg-[#FBE0E0] text-[#A32626]"
          }`}
        >
          {isAvailable ? (en ? "Ready" : "සූදානම්") : en ? "Busy" : "කාර්යබහුල"}
        </span>
      </div>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={getCutoutImageForLorry(lorry)}
        alt={`${name} ${lorry.plate}`}
        decoding="async"
        loading="lazy"
        className={`relative z-10 -mx-[6%] -mb-3 aspect-[900/576] w-[112%] max-w-none object-contain ${isAvailable ? "" : "opacity-60"}`}
      />

      {bus ? (
        <ul className="m-0 mt-auto grid list-none grid-cols-3 gap-2 p-0">
          {busFeatures(lorry, locale).map((feature, index) => (
            <li key={feature} className="flex min-w-0 flex-col items-center gap-1 rounded-[18px] bg-[#FFF5D2] px-1 py-2.5 text-center text-[12px] font-bold leading-[1.2] text-[#26231B]">
              <svg {...ICON} className="h-5 w-5 flex-none">
                <path d={BUS_ICONS[index + (busSeats(lorry) ? 0 : 1)]} />
              </svg>
              {feature}
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-auto grid grid-cols-2 gap-2.5">
          <div className="min-w-0 rounded-[18px] bg-[#FFF5D2] px-3 py-2.5">
            <p className="m-0 flex items-center gap-1.5 text-[12px] text-[#6F6A5A]">
              <svg {...ICON}>
                <path d="M6 8h12l1 12H5zM9 8V6a3 3 0 0 1 6 0v2" />
              </svg>
              {en ? "Payload" : "ධාරිතාව"}
            </p>
            <p className="m-0 mt-0.5 truncate text-[16px] font-bold tracking-tight text-[#26231B]" title={lorry.maxWeight}>
              {tidyWeight(lorry.maxWeight) || "-"}
            </p>
          </div>
          <div className="min-w-0 rounded-[18px] bg-[#FFF5D2] px-3 py-2.5">
            <p className="m-0 flex items-center gap-1.5 text-[12px] text-[#6F6A5A]">
              <svg {...ICON}>
                <path d="M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10" />
              </svg>
              {en ? "Cargo size" : "ප්‍රමාණය"}
            </p>
            <p className="m-0 mt-0.5 truncate text-[15px] font-bold tracking-tight text-[#26231B]" title={lorry.capacity}>
              {size || "-"}
            </p>
          </div>
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onSelect(lorry)}
          className="h-11 min-w-0 flex-1 cursor-pointer whitespace-nowrap rounded-[14px] border border-solid border-[#DDD8C6] bg-white px-1 text-[13px] font-medium text-[#26231B] active:scale-[0.98]"
        >
          {en ? "Specs" : "විස්තර"}
        </button>
        <button
          type="button"
          disabled={!isAvailable}
          onClick={() => onBook(lorry)}
          className="h-11 min-w-0 flex-[1.6] cursor-pointer whitespace-nowrap rounded-[14px] border-0 bg-[#FFC20E] px-1 text-[14px] font-bold text-[#26231B] transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[#E8E6DF] disabled:text-[#6F6A5A]"
        >
          {isAvailable ? (en ? "Book" : "වෙන්කරන්න") : en ? "Unavailable" : "සේවයේ නැත"}
        </button>
      </div>
    </article>
  );
}
