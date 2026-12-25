"use client";

import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { BrushStroke } from "@/components/BrushStroke";
import { HeroFeatures } from "@/components/HeroFeatures";
import { Cloud, Palm } from "@/components/Scenery";
import { PhoneBar } from "@/components/PhoneBar";
import { useLanguage } from "@/context/LanguageContext";
import styles from "./HomeHero.module.css";

const TEXT = {
  en: {
    book: "Book a vehicle",
  },
  si: {
    book: "වාහනයක් වෙන්කරන්න",
  },
};

/** Gemunu Libre leaves a gap after "ත්‍රි", so the rest of that word is pulled back in. */
const DISTRICT_SI = (
  <>
    ඕනෑම දිස්ත්‍රි<span className="-ml-[0.1em]">ක්කයකට,</span>
  </>
);

/** Each truck with the headline that goes with it, shown one after the other. */
const SLIDES = [
  {
    src: "/vehicles/maximo-box.webp",
    height: 576,
    en: { first: "Your load,", second: "any district,", last: "any hour.", alt: "Sithumina Transport box truck" },
    si: { first: "ඔබේ බඩු,", second: DISTRICT_SI, last: "ඕනෑම වේලාවක.", alt: "සිතුමිණ ට්‍රාන්ස්පෝට් ලොරිය" },
  },
  {
    src: "/vehicles/leyland-large.webp",
    height: 568,
    en: { first: "Heavy load,", second: "ten tons,", last: "one trip.", alt: "Sithumina Transport Ashok Leyland lorry" },
    si: { first: "බර වැඩි බඩු,", second: "ටොන් 10ක් වුණත්,", last: "එකම ගමනකින්.", alt: "සිතුමිණ ට්‍රාන්ස්පෝට් ලේලන්ඩ් ලොරිය" },
  },
  {
    src: "/vehicles/heavy-20ft-box-v2.webp",
    height: 618,
    en: { first: "Power door,", second: "20 ft long,", last: "8 ft tall.", alt: "Sithumina Transport 20ft power door lorry" },
    si: { first: "පවර් ඩෝර් එකක්,", second: "අඩි 20ක් දිග,", last: "අඩි 8ක් උස.", alt: "සිතුමිණ ට්‍රාන්ස්පෝට් අඩි 20 පවර් ඩෝර් ලොරිය" },
  },
  {
    src: "/vehicles/freezer-box.webp",
    height: 547,
    en: { first: "Frozen food,", second: "cold", last: "all the way.", alt: "Sithumina Transport freezer lorry" },
    si: { first: "ශීත කළ ආහාර,", second: "ගමන පුරාම,", last: "සීතල රැකගෙන.", alt: "සිතුමිණ ට්‍රාන්ස්පෝට් ෆ්‍රීසර් ලොරිය" },
  },
  {
    src: "/vehicles/coaster-bus-v2.webp",
    height: 500,
    en: { first: "Group trip,", second: "28 seats,", last: "full A/C.", alt: "Sithumina Transport Toyota Coaster bus" },
    si: { first: "කණ්ඩායම් ගමන්,", second: "ආසන 28ක්,", last: "A/C පහසුවෙන්.", alt: "සිතුමිණ ට්‍රාන්ස්පෝට් ටොයොටා කෝස්ටර් බස් රථය" },
  },
];

/** Four seconds at rest, plus the time the truck takes to drive in. */
const SLIDE_MS = 4000 + 1290;

const STROKE = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

/** Memoised so that changing slides never re-renders the photos. */
const TruckPhoto = memo(function TruckPhoto({
  index,
  locale,
  onReady,
}: {
  index: number;
  locale: keyof typeof TEXT;
  onReady: (index: number) => void;
}) {
  const slide = SLIDES[index];
  return (
    <Image
      src={slide.src}
      alt={slide[locale].alt}
      width={900}
      height={slide.height}
      preload={index === 0}
      loading={index === 0 ? undefined : "eager"}
      fetchPriority={index === 0 ? "high" : "low"}
      onLoad={() => onReady(index)}
      sizes="(max-width: 1023px) 105vw, 600px"
      className="h-auto w-full select-none"
    />
  );
});

/** The changing headline and truck. Kept apart so a slide change re-renders only this. */
function HeroSlides({ playing, locale }: { playing: boolean; locale: keyof typeof TEXT }) {
  const loaded = useRef(new Set<number>());
  const markLoaded = useCallback((index: number) => {
    loaded.current.add(index);
  }, []);
  const [slide, setSlide] = useState({ active: 0, leaving: -1 });

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setSlide((now) => {
        const next = (now.active + 1) % SLIDES.length;
        // Never show an empty road: wait until the next truck's photo has loaded
        return loaded.current.has(next) ? { active: next, leaving: now.active } : now;
      });
    }, SLIDE_MS);
    return () => clearInterval(timer);
  }, [playing]);

  const stateOf = (index: number) =>
    index === slide.active ? "active" : index === slide.leaving ? "leaving" : "idle";

  return (
    <>
      {/* Headline */}
      <div className="absolute inset-x-0 top-[calc(var(--u)*40)] px-[calc(var(--u)*18)] text-[#26231B] lg:left-12 lg:right-auto lg:top-[84px] lg:w-[48%] lg:px-0">
        <h1 className="font-head m-0 grid text-[#1D1B16]">
          {SLIDES.map((slideItem, index) => (
            <span
              key={slideItem.src}
              data-state={stateOf(index)}
              aria-hidden={index !== 0}
              className={`${styles.headline} col-start-1 row-start-1 block`}
            >
              <span className={`${styles.line} mb-[calc(var(--u)*2)] block text-[length:calc(var(--u)*25)] font-semibold leading-[1.2] lg:mb-1 lg:text-[32px] [html[lang=si]_&]:text-[length:calc(var(--u)*23)] lg:[html[lang=si]_&]:text-[29px]`}>{slideItem[locale].first}</span>
              <span className={`${styles.line} block text-[length:calc(var(--u)*51)] font-extrabold leading-[0.92] tracking-[-0.01em] lg:text-[clamp(58px,6.1vw,88px)] [html[lang=si]_&]:text-[length:calc(var(--u)*34)] [html[lang=si]_&]:leading-[1.22] [html[lang=si]_&]:tracking-normal lg:[html[lang=si]_&]:text-[clamp(38px,3.9vw,54px)]`}>
                <span className="block">{slideItem[locale].second}</span>
                <span className="relative isolate inline-block whitespace-nowrap">
                  {slideItem[locale].last}
                  <BrushStroke className={styles.brush} />
                </span>
              </span>
            </span>
          ))}
        </h1>
      </div>

      {/* Trucks */}
      {SLIDES.map((slideItem, index) => (
        <div
          key={slideItem.src}
          data-state={stateOf(index)}
          aria-hidden={index !== slide.active}
          className={`${styles.truck} absolute bottom-[calc(var(--u)*84)] left-[18%] w-[105%] max-w-none lg:bottom-[118px] lg:left-auto lg:right-[-6%] lg:w-[min(51%,600px)]`}
        >
          <TruckPhoto index={index} locale={locale} onReady={markLoaded} />
        </div>
      ))}
    </>
  );
}

/*
 * Sizing: below 1024px every size is written as calc(var(--u) * N), where N is the size in pixels
 * on a 390px-wide phone and --u is one 390th of the composition's width. The whole picture
 * therefore scales as one piece and looks the same on every phone and tablet. From 1024px up,
 * --u is 1px and the desktop layout uses its own sizes.
 */
export function HomeHero() {
  const { locale } = useLanguage();
  const words = TEXT[locale];

  const sectionRef = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(false);

  // Runs only while the hero is on screen, the tab is open and the visitor allows motion
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let onScreen = false;
    const update = () => setPlaying(onScreen && !document.hidden && !reduced.matches);
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      update();
    }, { threshold: 0.25 });
    observer.observe(section);
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      reduced.removeEventListener("change", update);
    };
  }, []);

  return (
    <section ref={sectionRef} className={`${playing ? "" : styles.paused} relative flex flex-col gap-4 bg-[linear-gradient(to_bottom,#FFC20E_0%,#FFC20E_34%,#FFCF3F_54%,#FFE08A_74%,#FCEFC8_89%,var(--bg)_100%)] lg:block lg:rounded-t-[36px]`}>
      <div className="relative overflow-hidden lg:h-[580px] lg:rounded-t-[36px]">
        {/* The ground runs the full width of the screen */}
        <div
          className="absolute inset-x-0 bottom-0 h-[24%] bg-[linear-gradient(to_bottom,rgba(255,236,176,0.75),rgba(255,236,176,0))] lg:h-[22%]"
          style={{ clipPath: "ellipse(130% 100% at 50% 100%)" }}
          aria-hidden="true"
        />

        <div className="mx-auto w-full max-w-[600px] [container-type:inline-size] lg:max-w-none lg:[container-type:normal]">
          <div className="relative aspect-[390/518] [--u:calc(100cqw/390)] lg:static lg:aspect-auto lg:[--u:1px]">
            {/* Scenery */}
            <div
              className="absolute left-[34%] top-[30%] aspect-square w-[66%] rounded-full bg-[linear-gradient(to_bottom,#FFD84D_25%,rgba(255,216,77,0)_72%)] lg:left-auto lg:right-[7%] lg:top-[8%] lg:w-[430px]"
              aria-hidden="true"
            />
            <Cloud className={`${styles.cloud} right-[-6%] top-[11%] w-[34%] lg:right-[3%] lg:top-[7%] lg:w-[150px]`} />
            <Cloud className={`${styles.cloudSlow} hidden lg:left-[40%] lg:top-[16%] lg:block lg:w-[120px]`} />
            <Palm className={`${styles.palm} bottom-[19%] left-[-3%] w-[17%] lg:hidden xl:bottom-[17%] xl:left-[43%] xl:block xl:w-[90px]`} />

            <HeroSlides playing={playing} locale={locale} />

            {/* The two phone numbers, in one bar below the truck */}
            <PhoneBar className="absolute inset-x-[calc(var(--u)*18)] bottom-[calc(var(--u)*16)] lg:inset-x-auto lg:bottom-11 lg:right-8 lg:w-[340px]" />
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[600px] [container-type:inline-size] lg:static lg:max-w-none lg:[container-type:normal]">
        <div className="px-[calc(100cqw*18/390)] [--u:calc(100cqw/390)] lg:absolute lg:bottom-11 lg:left-12 lg:px-0 lg:[--u:1px]">
          <HeroFeatures className="mb-[calc(var(--u)*22)] mt-[calc(var(--u)*4)] lg:mb-6 lg:-ml-2.5 lg:mt-0 lg:w-[340px]" />
          <Link
            href="/book-vehicle"
            className="flex h-[calc(var(--u)*60)] items-center justify-between gap-[calc(var(--u)*12)] whitespace-nowrap rounded-[calc(var(--u)*14)] bg-[#1D1B16] py-[calc(var(--u)*6)] pl-[calc(var(--u)*20)] pr-[calc(var(--u)*6)] text-[length:calc(var(--u)*17)] font-bold text-white no-underline transition-transform active:scale-[0.99] lg:w-[290px]"
          >
            {words.book}
            <span className="flex h-[calc(var(--u)*48)] w-[calc(var(--u)*48)] flex-none items-center justify-center rounded-[calc(var(--u)*10)] bg-[#FFC20E] text-[#1D1B16]">
              <svg className="h-[calc(var(--u)*22)] w-[calc(var(--u)*22)]" {...STROKE} strokeWidth={2.3}>
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
