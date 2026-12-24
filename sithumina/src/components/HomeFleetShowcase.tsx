"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { subscribePublicFleet } from "@/lib/db-services";
import type { Lorry } from "@/lib/mock-lorries";
import { ModernVehicleCard } from "./ModernVehicleCard";

export function HomeFleetShowcase() {
  const { locale } = useLanguage();
  const router = useRouter();
  const [fleet, setFleet] = useState<Lorry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let mounted = true;
    const unsubscribe = subscribePublicFleet(
      (vehicles) => {
        if (!mounted) return;
        setFleet(vehicles);
        setError(false);
        setLoading(false);
      },
      () => {
        if (!mounted) return;
        setError(true);
        setLoading(false);
      }
    );
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [reloadTick]);

  const openSpecs = (lorry: Lorry) => {
    router.push(`/book-vehicle?plate=${encodeURIComponent(lorry.plate)}&mode=detail`);
  };

  const openBook = (lorry: Lorry) => {
    router.push(`/book-vehicle?plate=${encodeURIComponent(lorry.plate)}`);
  };

  return (
    <section
      aria-label={locale === "en" ? "Individual Vehicles for Rent" : "කුලියට ගැනීමට ඇති වාහන"}
      className="w-full flex flex-col gap-3 sm:gap-4"
    >
      {/* Fleet Showcase Grid — 2 cards per row on mobile, 3-4 columns on desktop */}
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
          {[...Array(4)].map((_, idx) => (
            <div key={idx} className="flex flex-col pt-3">
              <div className="mx-3 h-[96px] sm:h-[130px] -mb-6 rounded-2xl bg-[#ECE7D8] animate-pulse relative z-10" />
              <div className="h-36 sm:h-44 rounded-[20px] bg-white border border-[#EAE4D3] pt-9 px-3 pb-3 animate-pulse" />
            </div>
          ))}
        </div>
      ) : error && fleet.length === 0 ? (
        <div className="p-8 sm:p-10 text-center bg-white rounded-2xl border border-amber-300 flex flex-col items-center gap-3 shadow-xs">
          <p className="text-sm font-bold text-[#26231B] m-0">
            {locale === "en"
              ? "Vehicles could not be loaded right now."
              : "වාහන ලැයිස්තුව දැනට ලබාගත නොහැක."}
          </p>
          <p className="text-xs text-[#6F6A5A] max-w-md m-0">
            {locale === "en"
              ? "Please tap Retry in a moment, or call 0112 984 984 to reserve directly."
              : "කරුණාකර මොහොතකින් නැවත උත්සාහ කරන්න, නැතහොත් 0112 984 984 අමතන්න."}
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setError(false);
              setReloadTick((t) => t + 1);
            }}
            className="px-5 py-2 rounded-xl bg-[#FFC20E] text-[#26231B] text-xs font-black border-0 cursor-pointer hover:opacity-90 shadow-xs"
          >
            {locale === "en" ? "Retry" : "නැවත උත්සාහ කරන්න"}
          </button>
        </div>
      ) : fleet.length === 0 ? (
        <div className="p-8 text-center bg-white rounded-2xl border border-[#EAE4D3] shadow-xs flex flex-col items-center gap-2">
          <p className="text-sm font-bold text-[#26231B] m-0">
            {locale === "en" ? "No vehicles available right now." : "දැනට වාහන ලබාගත නොහැක."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5 pt-1">
          {fleet.map((lorry, idx) => (
            <ModernVehicleCard
              key={lorry.id}
              lorry={lorry}
              locale={locale}
              priority={idx < 4}
              onSelect={openSpecs}
              onBook={openBook}
            />
          ))}
        </div>
      )}
    </section>
  );
}
