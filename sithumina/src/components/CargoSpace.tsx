"use client";

import React from "react";
import { Lorry } from "@/lib/mock-lorries";

/** Whether the lorry can take more cargo, with the driver's note. */
export function CargoSpace({ lorry, locale = "en" }: { lorry: Lorry; locale?: string }) {
  const open = lorry.hasAvailableSpace !== false;
  const text = open
    ? lorry.onBookingTrip
      ? locale === "en" ? "Space available for a shared load" : "මගදී බඩු පැටවීමට ඉඩ ඇත"
      : locale === "en" ? "Cargo space available" : "බඩු පැටවීමට ඉඩ ඇත"
    : locale === "en" ? "No free cargo space" : "ඉඩ නොමැත";
  return (
    <div
      className={`flex flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] ${
        open ? "bg-[#EBF7EE] border-[#BDE8C8] text-[#137333]" : "bg-[#F4F2EA] border-[#E0DBCB] text-[#6F6A5A]"
      }`}
    >
      <span className="font-bold">{text}</span>
      {lorry.spaceNotes && <span className="text-[#26231B] break-words">{lorry.spaceNotes}</span>}
    </div>
  );
}
