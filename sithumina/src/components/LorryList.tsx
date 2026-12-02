"use client";

import React from "react";
import { Lorry } from "@/lib/mock-lorries";
import { LorryStatusBadge } from "./LorryStatusBadge";
import { useLanguage } from "@/context/LanguageContext";
import { emptyLabel, updatedAgo } from "@/lib/lorry-status";

interface LorryListProps {
  lorries: Lorry[];
  selectedLorryId?: string | null;
  onSelectLorry?: (id: string) => void;
  loading?: boolean;
  className?: string;
}

export const LorryList: React.FC<LorryListProps> = ({
  lorries,
  selectedLorryId,
  onSelectLorry,
  loading = false,
  className = "",
}) => {
  const { t } = useLanguage();

  return (
    <div
      className={`bg-[var(--card)] border-l border-[var(--line)] p-3 flex flex-col gap-2 overflow-y-auto select-none ${className}`}
    >
      <div className="flex items-center justify-between">
        <h4 className="text-[13px] font-bold text-[var(--ink)] m-0">
          {t.map.nearbyTitle}
        </h4>
        <span className="text-[11px] font-semibold text-[var(--mut)]">
          {loading ? "..." : `${lorries.length} available`}
        </span>
      </div>

      <div className="flex flex-col gap-2">
        {loading ? (
          <div className="py-8 px-2 text-center text-[var(--mut)] text-[12px] flex flex-col items-center gap-2">
            <span className="font-bold text-[var(--ink)]">Connecting to live GPS...</span>
            <span className="text-[11px] leading-tight text-center text-[var(--mut)]">
              Syncing active fleet telemetry from Firestore.
            </span>
          </div>
        ) : lorries.length === 0 ? (
          <div className="py-8 px-2 text-center text-[var(--mut)] text-[12px] flex flex-col items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#EFECE1] border border-[#DDD7C6] flex items-center justify-center">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#26231B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M1 7h13v10H1zM14 10h5l3 3v4h-8"/>
                <circle cx="6" cy="18" r="2"/>
                <circle cx="17" cy="18" r="2"/>
              </svg>
            </div>
            <span className="font-bold text-[var(--ink)]">No Live Fleet Active</span>
            <span className="text-[11px] leading-tight text-center text-[var(--mut)]">
              Drivers registered via the Sithumina Driver App will appear here in real time.
            </span>
          </div>
        ) : (
          lorries.map((lorry) => {
            const isSelected = selectedLorryId === lorry.id;
            return (
              <div
                key={lorry.id}
                onClick={() => onSelectLorry?.(lorry.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectLorry?.(lorry.id);
                  }
                }}
                className={`flex flex-col items-start gap-1.5 p-[9px_10px] border border-[var(--line)] rounded-[10px] text-[12px] cursor-pointer transition-all ${
                  isSelected
                    ? "bg-[var(--y3)] border-[#FFC20E] ring-1 ring-[#FFC20E]"
                    : "bg-[var(--card)] hover:bg-[var(--y3)]"
                }`}
              >
                <div className="flex flex-col text-left">
                  <b className="text-[13px] font-extrabold text-[var(--ink)] leading-snug">
                    {lorry.plate}
                  </b>
                  <span className="text-[var(--mut)] font-medium text-[11.5px]">
                    {lorry.route}
                  </span>
                  {emptyLabel(lorry) && (
                    <span className="text-[11px] font-bold text-[#B36200]">{emptyLabel(lorry)}</span>
                  )}
                </div>
                <div className="flex w-full flex-wrap items-center justify-between gap-1">
                  <LorryStatusBadge status={lorry.status} hasSpace={lorry.hasAvailableSpace} standby={lorry.availabilityMode === "standby"} parkedTown={lorry.parkedTown} />
                  <span className="text-[10.5px] text-[var(--mut)]">{updatedAgo(lorry.updatedAt)}</span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
