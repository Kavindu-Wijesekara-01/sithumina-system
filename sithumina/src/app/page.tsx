"use client";

import React from "react";
import { BannerSlider } from "@/components/BannerSlider";
import { CTASection } from "@/components/CTASection";
import { HomeFleetShowcase } from "@/components/HomeFleetShowcase";

export default function HomePage() {
  return (
    <main
      className="p-3 sm:p-4 lg:p-[20px_28px] flex flex-col gap-3.5 lg:gap-5 flex-1 min-h-0 w-full max-w-[1440px] mx-auto"
      id="main-content"
    >
      {/* Hero announcement slideshow */}
      <BannerSlider />

      {/* Rental metrics strip + primary booking CTA */}
      <CTASection />

      {/* All individual rental vehicles with overlapping floating vehicle visuals */}
      <HomeFleetShowcase />
    </main>
  );
}
