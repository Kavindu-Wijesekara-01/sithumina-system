"use client";

import { useLanguage } from "@/context/LanguageContext";

const FEATURES = [
  // A speeding truck
  { en: "Fast", si: "ඉක්මන්", path: "M8 6h7v10h-4.500M15 9.500h3.500L22 13v3h-1.500M15 16h1M2 8h4M1 11.500h4M2 15h2M8 18.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18.200 18.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" },
  // Clock
  { en: "24 hours", si: "පැය 24", path: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.200 2" },
  // Shield with a tick
  { en: "Secure", si: "ආරක්ෂිත", path: "M12 2.800l7.500 2.800v5.600c0 4.700-3.100 8.200-7.500 10-4.400-1.800-7.500-5.300-7.500-10V5.600zM8.600 11.900l2.400 2.400 4.500-4.700" },
  // Map pin
  { en: "Island-wide", si: "දිවයින පුරා", path: "M19.500 10c0 5.800-7.500 11.500-7.500 11.500S4.500 15.800 4.500 10a7.500 7.500 0 0 1 15 0zM12 12.600a2.600 2.600 0 1 0 0-5.200 2.600 2.600 0 0 0 0 5.200z" },
];

/** Four service promises as round icons. Sizes are multiples of --u, which the parent sets. */
export function HeroFeatures({ className = "" }: { className?: string }) {
  const { locale } = useLanguage();
  return (
    <ul className={`m-0 grid list-none grid-cols-4 p-0 ${className}`}>
      {FEATURES.map((feature) => (
        <li key={feature.en} className="flex min-w-0 flex-col items-center gap-[calc(var(--u)*8)] text-center">
          <span className="flex h-[calc(var(--u)*58)] w-[calc(var(--u)*58)] items-center justify-center rounded-full bg-white text-[#1D1B16] shadow-[0_10px_24px_-12px_rgba(38,35,27,0.4)]">
            <svg className="h-[calc(var(--u)*27)] w-[calc(var(--u)*27)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={feature.path} />
            </svg>
          </span>
          <span className="whitespace-nowrap text-[length:calc(var(--u)*13)] font-semibold leading-tight text-[#1D1B16]">
            {locale === "en" ? feature.en : feature.si}
          </span>
        </li>
      ))}
    </ul>
  );
}
