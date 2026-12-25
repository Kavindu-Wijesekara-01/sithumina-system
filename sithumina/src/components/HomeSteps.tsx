"use client";

import Image from "next/image";
import { useLanguage } from "@/context/LanguageContext";
import { Reveal } from "./Reveal";

// Transparent background-removed studio cutouts featuring Sri Lankan Sithumina staff
const STEPS = [
  {
    src: "/home-staff-open-door-v2.webp",
    width: 978,
    height: 756,
    en: {
      first: "The right lorry",
      last: "for your load.",
      points: ["7 ft to 20 ft lorries", "Know the price before you pay"],
      alt: "Friendly Sri Lankan Sithumina Transport staff opening the back door of a white lorry",
    },
    si: {
      first: "ඔබේ බඩුවලට",
      last: "ගැළපෙන ලොරිය.",
      points: ["අඩි 7 සිට අඩි 20 දක්වා", "ගෙවීමට පෙර මිල දැනගන්න"],
      alt: "සුදු සිතුමිණ ට්‍රාන්ස්පෝට් ලොරියක පිටුපස දොර විවෘත කරන සේවකයා",
    },
  },
  {
    src: "/home-staff-unloading-v2.webp",
    width: 878,
    height: 658,
    en: {
      first: "Careful hands,",
      last: "safe goods.",
      points: ["Helpers to load and unload", "Packed neatly, kept safe"],
      alt: "Friendly Sri Lankan Sithumina Transport helper carefully unloading boxes from the back of a lorry",
    },
    si: {
      first: "පරිස්සමින්",
      last: "ගෙන යනවා.",
      points: ["පටවන්න, බාන්න උදව්කරුවන්", "පිළිවෙළට අසුරනවා"],
      alt: "ලොරියේ පිටුපසින් බඩු පරිස්සමින් බා දෙන සිතුමිණ ට්‍රාන්ස්පෝට් සේවකයා",
    },
  },
  // Both drawn by design/delivery/build.mjs
  {
    src: "/home-fast-delivery.webp",
    width: 1040,
    height: 700,
    en: {
      first: "Quick pickup,",
      last: "fast delivery.",
      points: ["Book any hour, 365 days", "Track your booking online"],
      alt: "A Sithumina Transport lorry on the move, with a stopwatch",
    },
    si: {
      first: "ඉක්මනින්",
      last: "ගෙනත් දෙනවා.",
      points: ["දින 365ම, පැය 24ම", "ඔබේ ඇණවුම ලුහුබඳින්න"],
      alt: "වේගයෙන් යන සිතුමිණ ට්‍රාන්ස්පෝට් ලොරියක් සහ ඔරලෝසුවක්",
    },
  },
  {
    src: "/home-island-wide-v2.webp",
    width: 700,
    height: 800,
    en: {
      first: "Colombo to Jaffna,",
      last: "island-wide.",
      points: ["All 25 districts", "Short and long trips"],
      alt: "Sithumina Transport staff member carrying boxes beside a map of Sri Lanka with lorries on its routes",
    },
    si: {
      first: "කොළඹ සිට යාපනයට,",
      last: "දිවයින පුරාම.",
      points: ["දිස්ත්‍රික්ක 25ටම", "කෙටි සහ දිගු ගමන්"],
      alt: "ලොරි ගමන් කරන ශ්‍රී ලංකා සිතියම ළඟ පෙට්ටි රැගෙන සිටින සිතුමිණ ට්‍රාන්ස්පෝට් සේවකයා",
    },
  },
];

/** Reasons to book: the picture on the left first, then on the right, and so on. */
export function HomeSteps() {
  const { locale } = useLanguage();
  return (
    <section className="flex flex-col gap-8 px-[18px] py-3 lg:gap-14 lg:px-0">
      {STEPS.map((step, index) => {
        const words = step[locale === "en" ? "en" : "si"];
        return (
          <Reveal key={step.src}>
            <div className={`mx-auto flex max-w-[920px] items-center gap-4 min-[375px]:gap-5 sm:gap-10 lg:gap-14 ${index % 2 ? "flex-row-reverse" : ""}`}>
              <Image
                src={step.src}
                alt={words.alt}
                width={step.width}
                height={step.height}
                sizes="(min-width: 1024px) 460px, (min-width: 640px) 420px, 50vw"
                className="h-auto w-[50%] flex-none select-none object-contain drop-shadow-[0_18px_28px_rgba(38,35,27,0.22)] transition-transform duration-300 hover:-translate-y-1 sm:w-[48%]"
              />
              <div className="min-w-0 flex-1">
                <h2 className="font-head m-0 text-[#1D1B16]">
                  <span className="block text-[18px] font-semibold leading-[1.2] sm:text-[26px] lg:text-[32px] [html[lang=si]_&]:text-[17px] sm:[html[lang=si]_&]:text-[25px]">{words.first}</span>
                  <span className="block text-[26px] font-extrabold leading-[1.08] sm:text-[42px] lg:text-[54px] [html[lang=si]_&]:text-[22px] [html[lang=si]_&]:leading-[1.25] sm:[html[lang=si]_&]:text-[36px] lg:[html[lang=si]_&]:text-[44px]">
                    {words.last}
                  </span>
                </h2>
                <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0 sm:mt-5 sm:gap-3">
                  {words.points.map((point) => (
                    <li key={point} className="flex items-start gap-2 text-[13px] font-medium leading-snug text-[#4A4535] sm:gap-3 sm:text-[17px]">
                      <span className="mt-px flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full bg-[#FFC20E] text-[#1D1B16] sm:h-6 sm:w-6">
                        <svg className="h-[11px] w-[11px] sm:h-3.5 sm:w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M5 12.500l4.500 4.500L19 7.500" />
                        </svg>
                      </span>
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Reveal>
        );
      })}
    </section>
  );
}
