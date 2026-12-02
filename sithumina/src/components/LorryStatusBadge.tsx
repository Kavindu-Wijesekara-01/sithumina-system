"use client";

import React from "react";
import { LorryStatus } from "@/lib/mock-lorries";
import { availabilityLabel } from "@/lib/lorry-status";
import { useLanguage } from "@/context/LanguageContext";

interface LorryStatusBadgeProps {
  status: LorryStatus;
  /** False once the driver or the office marks the lorry full. */
  hasSpace?: boolean;
  /** Parked at a town, with no live GPS. */
  standby?: boolean;
  parkedTown?: string;
  className?: string;
}

const TONES = {
  available: "bg-[#FFE08A] text-[#5B4300]",
  trip: "bg-[#DDF3E7] text-[#12663A]",
  full: "bg-[#ECEAE2] text-[#5F5A4A]",
  parked: "bg-[#E4ECF7] text-[#24456E]",
};

export const LorryStatusBadge: React.FC<LorryStatusBadgeProps> = ({
  status,
  hasSpace,
  standby,
  parkedTown,
  className = "",
}) => {
  const { locale } = useLanguage();
  const { text, tone } = availabilityLabel(
    { status, hasAvailableSpace: hasSpace, availabilityMode: standby ? "standby" : "gps", parkedTown },
    locale
  );

  return (
    <span
      className={`inline-block w-fit whitespace-nowrap font-extrabold text-[11px] px-2 py-[3px] rounded-full tracking-tight select-none ${TONES[tone]} ${className}`}
    >
      {text}
    </span>
  );
};
