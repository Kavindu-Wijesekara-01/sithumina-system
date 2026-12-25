"use client";

import React, { useEffect, useState } from "react";
import { HomeStats } from "@/components/HomeContact";
import { HomeFleetShowcase } from "@/components/HomeFleetShowcase";
import { HomeHero } from "@/components/HomeHero";
import { HomeReviews } from "@/components/HomeReviews";
import { HomeSteps } from "@/components/HomeSteps";
import { subscribePublicFleet } from "@/lib/db-services";
import type { Lorry } from "@/lib/mock-lorries";

export default function HomePage() {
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

  return (
    <main
      className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col gap-7 overflow-x-clip pb-10 lg:gap-10 lg:p-7"
      id="main-content"
    >
      {/* Headline truck and the trip search */}
      <HomeHero />

      {/* Vehicles ready to book */}
      <HomeFleetShowcase
        fleet={fleet}
        loading={loading}
        error={error}
        onRetry={() => {
          setLoading(true);
          setError(false);
          setReloadTick((t) => t + 1);
        }}
      />

      {/* How a trip goes: loading, then delivery */}
      <HomeSteps />

      {/* Company figures, then what customers say */}
      <HomeStats />
      <HomeReviews />
    </main>
  );
}
