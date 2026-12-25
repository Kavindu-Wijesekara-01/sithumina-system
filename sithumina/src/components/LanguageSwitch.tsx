"use client";

import React from "react";
import { useLanguage } from "@/context/LanguageContext";

interface LanguageSwitchProps {
  variant?: "desktop" | "mobile";
  className?: string;
}

export const LanguageSwitch: React.FC<LanguageSwitchProps> = ({
  variant = "desktop",
  className = "",
}) => {
  const { locale, setLocale, toggleLocale } = useLanguage();

  if (variant === "mobile") {
    return (
      <button
        onClick={toggleLocale}
        className={`bg-transparent p-0 text-[#1D1B16] font-extrabold active:opacity-60 flex items-center justify-center transition-colors cursor-pointer border-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#26231B] ${className}`}
        aria-label={`Switch to ${locale === "en" ? "Sinhala" : "English"} language`}
      >
        {locale === "en" ? "සිං" : "EN"}
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Language selection"
      className={`flex items-center bg-[rgba(38,35,27,0.12)] rounded-full p-[3px] select-none ${className}`}
    >
      <button
        type="button"
        onClick={() => setLocale("en")}
        aria-pressed={locale === "en"}
        className={`border-0 font-sans text-[12px] font-bold px-[10px] py-[5px] rounded-full cursor-pointer transition-all ${
          locale === "en"
            ? "bg-[#26231B] text-[var(--y)] shadow-sm"
            : "bg-transparent text-[#26231B] hover:text-black"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLocale("si")}
        aria-pressed={locale === "si"}
        className={`border-0 font-sans text-[12px] font-bold px-[10px] py-[5px] rounded-full cursor-pointer transition-all ${
          locale === "si"
            ? "bg-[#26231B] text-[var(--y)] shadow-sm"
            : "bg-transparent text-[#26231B] hover:text-black"
        }`}
      >
        සිං
      </button>
    </div>
  );
};
