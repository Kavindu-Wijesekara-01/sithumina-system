"use client";

import React from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";

// Short names, so each link stays on one line
const GROUPS = [
  {
    en: "Services",
    si: "සේවා",
    links: [
      { href: "/book-vehicle", en: "Book a lorry", si: "ලොරියක් වෙන්කරන්න" },
      { href: "/login", en: "My bookings", si: "මගේ වෙන්කිරීම්" },
      { href: "/register-vehicle", en: "Register a lorry", si: "ලොරියක් ලියාපදිංචිය" },
    ],
  },
  {
    en: "Company",
    si: "ආයතනය",
    links: [
      { href: "/about", en: "About us", si: "අපි ගැන" },
      { href: "/reviews", en: "Reviews", si: "සමාලෝචන" },
      { href: "/faq", en: "Q&A", si: "ප්‍රශ්න සහ පිළිතුරු" },
    ],
  },
];

export const FooterQuickLinks: React.FC = () => {
  const { locale } = useLanguage();
  const lang = locale === "en" ? "en" : "si";

  return (
    <nav aria-label="Footer" className="grid grid-cols-2 gap-x-5">
      {GROUPS.map((group) => (
        <div key={group.en}>
          <h2 className="m-0 mb-2 text-[15px] font-bold text-white">{group[lang]}</h2>
          <ul className="m-0 list-none p-0 text-[14.5px]">
            {group.links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="inline-block py-2 font-medium leading-snug text-[#D9D5C7] no-underline hover:text-[#FFC20E]">
                  {link[lang]}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
};
