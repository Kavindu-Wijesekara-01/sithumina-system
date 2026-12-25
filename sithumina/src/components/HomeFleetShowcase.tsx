"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import type { Lorry } from "@/lib/mock-lorries";
import { HomeVehicleCard } from "./HomeVehicleCard";

/** The rest of the fleet is on the vehicles page. */
const HOME_LIMIT = 12;

interface HomeFleetShowcaseProps {
  fleet: Lorry[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}

export function HomeFleetShowcase({ fleet, loading, error, onRetry }: HomeFleetShowcaseProps) {
  const { locale } = useLanguage();
  const router = useRouter();
  const en = locale === "en";

  const shown = useMemo(
    () =>
      [...fleet]
        .sort((a, b) => Number(b.isAvailable !== false) - Number(a.isAvailable !== false))
        .slice(0, HOME_LIMIT),
    [fleet]
  );

  const openSpecs = (lorry: Lorry) => {
    router.push(`/book-vehicle?plate=${encodeURIComponent(lorry.plate)}&mode=detail`);
  };

  const openBook = (lorry: Lorry) => {
    router.push(`/book-vehicle?plate=${encodeURIComponent(lorry.plate)}`);
  };

  const track =
    "scrollbar-none flex snap-x snap-mandatory gap-5 overflow-x-auto px-[18px] pb-3 pt-1 scroll-pl-[18px] md:px-[18px] lg:grid lg:grid-cols-3 lg:gap-5 lg:overflow-visible lg:px-0 2xl:grid-cols-4";
  const slot = "flex w-[calc(100%-64px)] max-w-[360px] flex-none snap-start md:w-[330px] lg:w-auto lg:max-w-none";

  return (
    <section
      aria-label={en ? "Individual Vehicles for Rent" : "කුලියට ගැනීමට ඇති වාහන"}
      className="flex w-full flex-col gap-3.5 lg:gap-5"
    >
      <div className="flex items-baseline justify-between px-[18px] lg:px-1">
        <h2 className="ui-title lg:!text-[36px]">
          {en ? "Our vehicles" : "අපේ වාහන"}
        </h2>
        <Link
          href="/book-vehicle"
          className="flex h-9 items-center text-[14px] font-medium text-[#6F6A5A] no-underline hover:text-[#26231B]"
        >
          {en ? "View all" : "සියල්ල බලන්න"}
        </Link>
      </div>

      {loading ? (
        <div className={track}>
          {[...Array(4)].map((_, idx) => (
            <div key={idx} className={`${slot} h-[400px] animate-pulse rounded-[28px] bg-white`} />
          ))}
        </div>
      ) : error && fleet.length === 0 ? (
        <div className="mx-[18px] flex flex-col items-center gap-3 rounded-[28px] bg-white p-8 text-center lg:mx-0">
          <p className="m-0 text-sm font-bold text-[#26231B]">
            {en ? "Vehicles could not be loaded right now." : "වාහන ලැයිස්තුව දැනට ලබාගත නොහැක."}
          </p>
          <p className="m-0 max-w-md text-xs text-[#6F6A5A]">
            {en
              ? "Please tap Retry in a moment, or call 0112 984 984 to reserve directly."
              : "කරුණාකර මොහොතකින් නැවත උත්සාහ කරන්න, නැතහොත් 0112 984 984 අමතන්න."}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="h-10 cursor-pointer rounded-full border-0 bg-[#FFC20E] px-6 text-[13px] font-bold text-[#26231B]"
          >
            {en ? "Retry" : "නැවත උත්සාහ කරන්න"}
          </button>
        </div>
      ) : fleet.length === 0 ? (
        <div className="mx-[18px] rounded-[28px] bg-white p-8 text-center lg:mx-0">
          <p className="m-0 text-sm font-bold text-[#26231B]">
            {en ? "No vehicles available right now." : "දැනට වාහන ලබාගත නොහැක."}
          </p>
        </div>
      ) : (
        <div className={track}>
          {shown.map((lorry) => (
            <div key={lorry.id} className={slot}>
              <HomeVehicleCard lorry={lorry} locale={locale} onSelect={openSpecs} onBook={openBook} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
