"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { useLiveLorries } from "@/hooks/useLiveLorries";
import { LorryStatusBadge } from "@/components/LorryStatusBadge";
import { LorryDetailModal } from "@/components/LorryDetailModal";
import { LiveLorryBookingModal } from "@/components/LiveLorryBookingModal";
import { Lorry } from "@/lib/mock-lorries";
import { CargoSpace } from "@/components/CargoSpace";
import { emptyLabel, updatedAgo } from "@/lib/lorry-status";

export default function FindEmptyLorryPage() {
  const { locale } = useLanguage();
  const { lorries: liveLorries, loading, error, refresh } = useLiveLorries();
  const [searchTerm, setSearchTerm] = useState("");
  const [openedLorry, setActiveModalLorry] = useState<Lorry | null>(null);
  const [chosenLorry, setBookingLorry] = useState<Lorry | null>(null);
  // An open window follows the lorry's latest position and space
  const latest = (lorry: Lorry | null) => lorry && (liveLorries.find((l) => l.id === lorry.id) || lorry);
  const activeModalLorry = latest(openedLorry);
  const bookingLorry = latest(chosenLorry);

  // Every lorry that is online or on a trip
  const emptyLorries = liveLorries.filter((l) => l.isLive === true);

  const filtered = emptyLorries.filter(
    (l) =>
      l.plate.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.route.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (l.vehicleType && l.vehicleType.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (l.driverName && l.driverName.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <main className="p-4 lg:p-[24px_32px] flex flex-col gap-6 max-w-5xl mx-auto w-full select-none">
      {/* Header Section */}
      <div className="flex flex-col gap-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--y2)] text-[#5B4300] text-xs font-bold w-fit">
          <span className="w-2 h-2 rounded-full bg-[#1E9E5A] animate-pulse"></span>
          <span>
            {loading
              ? locale === "en"
                ? "Checking live lorries..."
                : "සජීවී හිස් ලොරි පරීක්ෂා කරමින්..."
              : `${emptyLorries.length} ${
                  locale === "en" ? "Lorries Live Now" : "සජීවී ලොරි"
                }`}
          </span>
        </div>
        <h1 className="text-2xl lg:text-3xl font-extrabold text-[var(--ink)] tracking-tight">
          {locale === "en" ? "Book a Live Lorry" : "සජීවී ලොරියක් වෙන්කරන්න"}
        </h1>
        <p className="text-[var(--mut)] text-sm leading-relaxed max-w-2xl">
          {locale === "en"
            ? "These lorries are online now. Book an available one, or add a load to one that is on a trip."
            : "මෙම ලොරි දැන් සබැඳිව ඇත. ලබාගත හැකි ලොරියක් වෙන්කරන්න, නැතහොත් ගමනක යෙදෙන ලොරියකට බඩු එක් කරන්න."}
        </p>
      </div>

      {/* Search Filter */}
      <div className="flex items-center gap-3 bg-[var(--card)] p-3 rounded-2xl border border-[var(--line)] shadow-xs max-w-md">
        <svg
          className="w-4 h-4 text-[var(--mut)]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-5-5" strokeLinecap="round" />
        </svg>
        <input
          id="find-live-lorry-search"
          name="search"
          aria-label={locale === "en" ? "Filter live lorries by city or plate" : "නගරය හෝ අංකය අනුව සජීවී ලොරි සොයන්න"}
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder={
            locale === "en"
              ? "Filter by city or plate (e.g. Galle, WP LK)..."
              : "නගරය හෝ අංකය අනුව සොයන්න..."
          }
          className="bg-transparent border-0 text-sm w-full outline-none text-[var(--ink)] placeholder:text-[var(--mut)]"
        />
        {searchTerm && (
          <button
            type="button"
            onClick={() => setSearchTerm("")}
            className="text-xs text-[var(--mut)] hover:text-[var(--ink)] px-1 cursor-pointer font-bold"
          >
            ✕
          </button>
        )}
      </div>

      {/* Grid of Lorries */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-48 rounded-2xl bg-[var(--card)] border border-[var(--line)] animate-pulse" />
          ))}
        </div>
      ) : error && emptyLorries.length === 0 ? (
        <div className="py-12 px-6 rounded-2xl bg-[var(--card)] border border-amber-300 text-center flex flex-col items-center justify-center gap-3">
          <span className="font-extrabold text-base text-[var(--ink)]">
            {locale === "en"
              ? "Live lorries could not be loaded right now"
              : "සජීවී ලොරි දත්ත දැනට ලබාගත නොහැක"}
          </span>
          <span className="text-xs text-[var(--mut)] max-w-md leading-relaxed">
            {locale === "en"
              ? "Please try refreshing in a moment, or reserve a registered vehicle in advance."
              : "කරුණාකර මොහොතකින් නැවත උත්සාහ කරන්න, නැතහොත් ලියාපදිංචි වාහනයක් කල්තියා වෙන්කරන්න."}
          </span>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={refresh}
              className="px-4 py-2 rounded-xl bg-[var(--y)] text-[#26231B] text-xs font-black cursor-pointer hover:opacity-90 border-0 shadow-xs"
            >
              {locale === "en" ? "Retry" : "නැවත උත්සාහ කරන්න"}
            </button>
            <Link
              href="/book-vehicle"
              className="px-4 py-2 rounded-xl bg-[var(--bg)] border border-[var(--line)] text-[var(--ink)] text-xs font-bold no-underline hover:border-[#FFC20E]"
            >
              {locale === "en" ? "Browse Fleet →" : "ලොරි රථ බලන්න →"}
            </Link>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-14 px-6 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-center flex flex-col items-center justify-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--y3)] flex items-center justify-center text-[#5B4300]">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="1" y="3" width="15" height="13"/>
              <polygon points="16,8 20,8 23,11 23,16 16,16 16,8"/>
              <circle cx="5.5" cy="18.5" r="2.5"/>
              <circle cx="18.5" cy="18.5" r="2.5"/>
            </svg>
          </div>
          <span className="font-extrabold text-base text-[var(--ink)]">
            {searchTerm
              ? (locale === "en" ? "No Live Lorries Match Your Search" : "ගැලපෙන ලොරි රථ හමු නොවීය")
              : (locale === "en" ? "No Live Lorries Right Now" : "දැනට ගමනක යෙදෙන ලොරි රථ නොමැත")}
          </span>
          <span className="text-xs text-[var(--mut)] max-w-md leading-relaxed">
            {locale === "en"
              ? "Lorries appear here while their drivers are sharing a live position. You can also reserve a registered vehicle in advance."
              : "රියදුරන් සජීවී ස්ථානය බෙදා ගන්නා විට ලොරි රථ මෙහි දිස්වේ. ලියාපදිංචි වාහනයක් කල්තියා වෙන්කළ හැක."}
          </span>
          <Link
            href="/book-vehicle"
            className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--y)] text-[#26231B] text-xs font-black no-underline hover:opacity-90 transition-all shadow-xs cursor-pointer"
          >
            <span>{locale === "en" ? "Browse All Fleet Lorries →" : "සියලු ලොරි රථ බලන්න →"}</span>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((lorry) => {
            const dialPhone =
              lorry.driverPhone && lorry.driverPhone.length > 5
                ? lorry.driverPhone
                : "+94755984984";

            return (
              <div
                key={lorry.id}
                onClick={() => setActiveModalLorry(lorry)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveModalLorry(lorry);
                  }
                }}
                className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] hover:border-[#FFC20E] transition-all shadow-xs flex flex-col justify-between gap-4 cursor-pointer hover:shadow-md"
              >
                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-base font-extrabold text-[var(--ink)] tracking-tight">
                      {lorry.plate}
                    </span>
                    <LorryStatusBadge status={lorry.status} hasSpace={lorry.hasAvailableSpace} standby={lorry.availabilityMode === "standby"} parkedTown={lorry.parkedTown} />
                    <span className="w-full text-[11px] text-[var(--mut)]">
                      {lorry.availabilityMode === "standby"
                        ? `${locale === "en" ? "Parked at" : "නැවතී ඇත්තේ"} ${lorry.startLocation} · `
                        : ""}
                      {updatedAgo(lorry.updatedAt, locale)}
                    </span>
                  </div>

                  <div className="text-xs text-[var(--mut)] flex flex-col gap-1.5 bg-[var(--y3)] p-2.5 rounded-xl border border-[var(--line)]">
                    <div>
                      <strong className="text-[var(--ink)] font-bold">
                        {locale === "en" ? "Route:" : "ගමන් මඟ:"}
                      </strong>{" "}
                      <span className="text-[var(--ink)] font-semibold">{lorry.route}</span>
                    </div>

                    {lorry.driverName && (
                      <div>
                        <strong className="text-[var(--ink)] font-bold">
                          {locale === "en" ? "Driver:" : "රියදුරු:"}
                        </strong>{" "}
                        {lorry.driverName}
                      </div>
                    )}

                    {lorry.capacity && (
                      <div>
                        <strong className="text-[var(--ink)] font-bold">
                          {locale === "en" ? "Capacity:" : "ධාරිතාව:"}
                        </strong>{" "}
                        {lorry.capacity}
                      </div>
                    )}

                    {lorry.status === "on_trip" && emptyLabel(lorry, locale) ? (
                      <div className="font-bold text-[#B36200]">{emptyLabel(lorry, locale)}</div>
                    ) : (
                      lorry.emptyTime && (
                        <div>
                          <strong className="text-[var(--ink)] font-bold">
                            {locale === "en" ? "Available Time:" : "හිස්වන වේලාව:"}
                          </strong>{" "}
                          {lorry.emptyTime}
                        </div>
                      )
                    )}

                    {/* Facility Tags */}
                    {(lorry.hasFreezer || lorry.hasHelper || lorry.availableSpace) && (
                      <div className="flex flex-wrap gap-1 mt-1 pt-1 border-t border-[var(--line)]">
                        {lorry.availableSpace && (
                          <span className="px-2 py-0.5 rounded-md bg-[#FFF3C4] text-[#5B4300] font-bold text-[10px]">
                            {lorry.availableSpace}
                          </span>
                        )}
                        {lorry.hasFreezer && (
                          <span className="px-2 py-0.5 rounded-md bg-[#E1F0FF] text-[#004B87] font-bold text-[10px]">
                            {locale === "en" ? "Freezer" : "ශීතකරණ පහසුකම්"}
                          </span>
                        )}
                        {lorry.hasHelper && (
                          <span className="px-2 py-0.5 rounded-md bg-[#E8F8F0] text-[#1E9E5A] font-bold text-[10px]">
                            {locale === "en" ? "Helper Onboard" : "ගෝලයෙකු ඇත"}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <CargoSpace lorry={lorry} locale={locale} />
                </div>

                {/* Card Action Buttons */}
                <div
                  className="flex items-center gap-2 pt-2 border-t border-[var(--line)]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => setBookingLorry(lorry)}
                    disabled={lorry.hasAvailableSpace === false}
                    className="disabled:opacity-50 disabled:cursor-not-allowed flex-1 py-2 px-2 text-center rounded-xl bg-[var(--y)] hover:bg-[#e6ad00] text-[#26231B] font-extrabold text-xs transition-all shadow-xs border-0 cursor-pointer flex items-center justify-center gap-1"
                  >
                    <svg
                      className="w-3.5 h-3.5 text-[#26231B]"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                    </svg>
                    <span>{locale === "en" ? "Book" : "වෙන්කරන්න"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBookingLorry(lorry)}
                    disabled={lorry.hasAvailableSpace === false}
                    className="disabled:opacity-50 disabled:cursor-not-allowed p-2 rounded-xl bg-[var(--bg)] hover:bg-[#FFC20E] text-[var(--ink)] font-bold text-xs border border-[var(--line)] transition-all shadow-xs flex items-center justify-center cursor-pointer"
                    title={locale === "en" ? "Driver contact available upon booking & payment slip upload" : "වෙන්කිරීමෙන් සහ රිසිට්පත යැවීමෙන් පසු රියදුරු අංකය ලැබේ"}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveModalLorry(lorry)}
                    className="flex-1 py-2 px-2 text-center rounded-xl bg-[#26231B] hover:bg-[#1a1813] text-[var(--y)] font-extrabold text-xs transition-all shadow-xs border-0 cursor-pointer"
                  >
                    {locale === "en" ? "Route Map" : "සිතියම"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Dedicated Route Map Modal for Selected Lorry */}
      <LorryDetailModal
        lorry={activeModalLorry}
        onClose={() => setActiveModalLorry(null)}
      />

      {/* Live Lorry Booking Modal */}
      <LiveLorryBookingModal
        lorry={bookingLorry}
        isOpen={Boolean(bookingLorry)}
        onClose={() => setBookingLorry(null)}
      />
    </main>
  );
}
