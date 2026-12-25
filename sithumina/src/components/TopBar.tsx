"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { BrandLogo } from "./BrandLogo";
import { Logo } from "./Logo";
import { PhoneLinks } from "./PhoneLinks";
import { LanguageSwitch } from "./LanguageSwitch";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";

interface TopBarProps {
  onOpenMobileMenu?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onOpenMobileMenu }) => {
  const { t, locale } = useLanguage();
  const { profile } = useAuth();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <header className="sticky top-0 z-40 w-full select-none rounded-b-[28px] bg-[var(--y)] lg:rounded-none pt-[env(safe-area-inset-top)] text-[#26231B]">
      {/* DESKTOP TOP BAR (≥1024px, ~72px high, 3 columns) */}
      <div className="hidden lg:grid grid-cols-[240px_1fr_auto] items-center h-[72px] px-6 gap-4 max-w-[1920px] mx-auto">
        {/* Left Column: Logo mark from public/logo.png */}
        <div className="flex items-center">
          <Logo variant="desktop" />
        </div>

        {/* Centre Column: Logo from public/logo.png + Sithumina Transport bold Sinhala text in red + Phone links */}
        <div className="flex flex-col items-center justify-center text-center">
          <div className="flex items-center justify-center gap-3">
            <Image
              src="/logo.png"
              alt="Sithumina Transport Logo"
              width={68}
              height={52}
              className="h-[40px] sm:h-[44px] w-auto object-contain flex-none drop-shadow-xs"
              priority
              unoptimized
            />
            <div className="flex flex-col items-stretch w-fit">
              <span
                className="text-[24px] sm:text-[26px] font-black tracking-tight text-[#C51616] leading-none m-0 select-none text-center whitespace-nowrap"
                style={{
                  WebkitTextStroke: "1px #ffffff",
                  paintOrder: "stroke fill",
                  textShadow: "0 0 2px #ffffff, 0 1px 2px rgba(255,255,255,0.8)",
                }}
              >
                SITHUMINA TRANSPORT
              </span>
              <PhoneLinks
                size="sm"
                className="mt-1 w-full flex items-center justify-between gap-3"
                itemClassName="!text-[11px] sm:!text-[11.5px]"
              />
            </div>

            {/* 24 Hours / 365 Days Authentic Service Badge */}
            <div className="flex items-center justify-center flex-none pl-1 select-none">
              <Image
                src="/service-badge.png"
                alt="දින 365 පැය 24 පුරා"
                width={80}
                height={197}
                className="h-[46px] sm:h-[50px] w-auto object-contain drop-shadow-xs select-none"
                priority
              />
            </div>
          </div>
        </div>

        {/* Right Column: Login/Profile button + Language Switch */}
        <div className="flex items-center justify-end gap-2">
          <Link
            href="/login"
            className="border-0 bg-[#26231B] text-[var(--y)] text-[12px] font-extrabold py-[7px] px-[14px] rounded-[9px] cursor-pointer hover:bg-[#1a1813] transition-all no-underline shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#26231B] flex items-center gap-1.5"
          >
            <span className="flex items-center gap-1.5" suppressHydrationWarning>
              {mounted && profile ? (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                  <span>
                    {profile.name &&
                    profile.name !== "Valued Customer" &&
                    profile.name !== "Customer"
                      ? profile.name.split(" ")[0]
                      : locale === "en"
                      ? "Account"
                      : "ගිණුම"}
                  </span>
                </>
              ) : (
                <span>{t.login}</span>
              )}
            </span>
          </Link>
          <LanguageSwitch variant="desktop" />
        </div>
      </div>

      {/* PHONE AND TABLET BAR (<1024px): scales with the screen like the home hero (--u = 1px at 390px) */}
      <div className="mx-auto flex h-[calc(var(--u)*60)] max-w-[600px] items-center justify-between px-[calc(var(--u)*12)] [--u:calc(min(100vw,600px)/390)] lg:hidden">
        <BrandLogo priority />
        <div className="flex flex-none items-center">
          <LanguageSwitch variant="mobile" className="h-[calc(var(--u)*44)] w-[calc(var(--u)*36)] text-[length:calc(var(--u)*14)]" />
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label={t.menu}
            className="-mr-[calc(var(--u)*6)] flex h-[calc(var(--u)*44)] w-[calc(var(--u)*44)] cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-[#1D1B16] active:opacity-60"
          >
            <svg className="h-[calc(var(--u)*28)] w-[calc(var(--u)*28)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
};
