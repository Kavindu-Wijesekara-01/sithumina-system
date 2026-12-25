"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { siteConfig } from "@/lib/site-config";

const ICON = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  className: "h-5 w-5",
  "aria-hidden": true,
} as const;

const PATHS = {
  home: <path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  vehicles: (
    <>
      <path d="M1 7h13v10H1zM14 10h5l3 3v4h-8" />
      <circle cx="6" cy="18" r="2" />
      <circle cx="17" cy="18" r="2" />
    </>
  ),
  account: (
    <>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </>
  ),
  call: (
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  ),
};

/** How far a visitor scrolls before the bar slides in. */
const SHOW_AFTER = 60;

function onPageMove(update: () => void) {
  const observer = new ResizeObserver(update);
  observer.observe(document.body);
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  return () => {
    observer.disconnect();
    window.removeEventListener("scroll", update);
    window.removeEventListener("resize", update);
  };
}

/** Hidden at the top of a page; a page too short to scroll always keeps its bar. */
const isBarShown = () =>
  window.scrollY > SHOW_AFTER ||
  document.documentElement.scrollHeight - window.innerHeight <= SHOW_AFTER;

export const BottomNav: React.FC = () => {
  const shown = useSyncExternalStore(onPageMove, isBarShown, () => false);
  const pathname = usePathname();
  const { locale } = useLanguage();
  const si = locale === "si";

  const items = [
    { key: "home", href: "/", label: si ? "මුල් පිටුව" : "Home", active: pathname === "/" },
    { key: "vehicles", href: "/book-vehicle", label: si ? "වාහන" : "Vehicles", active: pathname === "/book-vehicle" },
    { key: "account", href: "/login", label: si ? "මගේ ගිණුම" : "My Account", active: pathname === "/login" },
    {
      key: "call",
      href: siteConfig.phoneNumbers[0]?.link || "tel:0112984984",
      label: si ? "අමතන්න" : "Call",
      active: pathname === "/contact",
    },
  ] as const;

  return (
    <nav
      inert={!shown}
      className={`fixed inset-x-0 bottom-0 z-40 rounded-t-[28px] bg-white px-1.5 shadow-[0_-10px_30px_-12px_rgba(38,35,27,0.28)] select-none transition-[translate,visibility] duration-300 ease-out motion-reduce:transition-none lg:hidden ${
        shown ? "visible translate-y-0" : "invisible translate-y-[130%]"
      }`}
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label={si ? "ප්‍රධාන සංචලනය" : "Main navigation"}
    >
      <ul className="m-0 grid list-none grid-cols-4 p-0">
        {items.map((item) => (
          <li key={item.key} className="min-w-0">
            <Link
              href={item.href}
              aria-label={item.label}
              aria-current={item.active ? "page" : undefined}
              className="flex h-[70px] flex-col items-center justify-center gap-1 text-[#26231B] no-underline active:opacity-70"
            >
              <span
                className={`flex h-8 w-[60px] items-center justify-center rounded-full transition-colors ${
                  item.active ? "bg-[#FFC20E]" : "bg-transparent text-[#6F6A5A]"
                }`}
              >
                <svg {...ICON}>{PATHS[item.key]}</svg>
              </span>
              <span className={`max-w-full truncate px-1 text-[11px] leading-[1.35] ${item.active ? "font-bold" : "font-medium text-[#6F6A5A]"}`}>
                {item.label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
};
