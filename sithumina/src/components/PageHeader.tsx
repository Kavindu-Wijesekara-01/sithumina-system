"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { BrushStroke } from "./BrushStroke";

interface PageHeaderProps {
  /** Small first line of the title. */
  first: string;
  /** Large second line, underlined with the brush stroke. */
  last: string;
  /** Lorry cutout from /public/vehicles, without the extension. */
  truck?: string;
  /** Where the back arrow goes; a function steps back inside the page. */
  onBack?: () => void;
}

/** The yellow top of every page: it continues the nav bar and fades into the page, like the home hero. */
export function PageHeader({ first, last, truck, onBack }: PageHeaderProps) {
  const { locale } = useLanguage();
  const backLabel = locale === "en" ? "Back" : "ආපසු";
  const backClass =
    "-ml-2 flex h-10 w-10 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-[#1D1B16] active:opacity-60";
  const arrow = (
    <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5M11 18l-6-6 6-6" />
    </svg>
  );

  return (
    <header className="relative w-full overflow-hidden bg-[linear-gradient(to_bottom,#FFC20E_0%,#FFCF3F_45%,#FCEFC8_85%,var(--bg)_100%)]">
      <div className="relative mx-auto flex min-h-[176px] w-full max-w-6xl flex-col px-[18px] pb-9 pt-2 lg:min-h-[230px] lg:px-8 lg:pt-6">
        {onBack ? (
          <button type="button" onClick={onBack} aria-label={backLabel} className={backClass}>
            {arrow}
          </button>
        ) : (
          <Link href="/" aria-label={backLabel} className={`${backClass} lg:hidden`}>
            {arrow}
          </Link>
        )}
        <h1 className={`font-head relative z-10 m-0 mt-auto text-[#1D1B16] ${truck ? "max-w-[62%]" : ""}`}>
          <span className="block text-[22px] font-semibold leading-[1.2] lg:text-[28px]">{first}</span>
          <span className="relative isolate inline-block text-[38px] font-extrabold leading-[1.02] lg:text-[58px] [html[lang=si]_&]:text-[29px] [html[lang=si]_&]:leading-[1.25] lg:[html[lang=si]_&]:text-[46px]">
            {last}
            <BrushStroke className="absolute -bottom-[0.2em] -left-[0.05em] -z-10 h-[0.24em] w-[calc(100%+0.12em)]" />
          </span>
        </h1>
        {truck && (
          <Image
            src={`/vehicles/${truck}.webp`}
            alt=""
            width={900}
            height={570}
            preload
            sizes="(max-width: 1023px) 52vw, 380px"
            className="pointer-events-none absolute -right-[7%] bottom-3 h-auto w-[50%] max-w-[225px] select-none sm:right-4 lg:right-8 lg:w-[320px] lg:max-w-none"
          />
        )}
      </div>
    </header>
  );
}

/** The column under the page header. */
export function PageBody({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`mx-auto flex w-full max-w-6xl flex-col gap-5 px-[18px] pb-10 pt-2 lg:gap-6 lg:px-8 lg:pb-14 ${className}`}>
      {children}
    </div>
  );
}
