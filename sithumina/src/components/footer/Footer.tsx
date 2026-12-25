"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { siteConfig } from "@/lib/site-config";
import { FooterQuickLinks } from "./FooterQuickLinks";
import { FooterScene } from "./FooterScene";
import { FooterSocialLinks } from "./FooterSocialLinks";

const ICONS = {
  phone: "M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z",
  whatsapp: "M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.6A8.5 8.5 0 1 1 21 11.5z",
  pin: "M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
};

function ContactRow({ icon, label, value, href, external }: {
  icon: keyof typeof ICONS;
  label: string;
  value: string;
  href: string;
  external?: boolean;
}) {
  return (
    <a
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      className="group flex items-center gap-3 py-2 text-white no-underline"
    >
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#FFC20E] text-[#1D1B16]">
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={ICONS[icon]} />
        </svg>
      </span>
      <span className="min-w-0">
        <span className="block text-[12.5px] leading-tight text-[#A8A392]">{label}</span>
        <span className="mt-0.5 block text-[15px] font-semibold leading-snug group-hover:text-[#FFC20E]">{value}</span>
      </span>
    </a>
  );
}

export const Footer: React.FC = () => {
  const { t, locale } = useLanguage();
  const en = locale === "en";

  return (
    <footer
      aria-label={t.footer.ariaLabel}
      className="mt-auto w-full text-white"
    >
      <FooterScene />
      {/* The dark ground starts here, not on the footer: behind the scene it showed as a hairline
          along the top on some screens. On phones it runs on behind the fixed bottom bar. */}
      <div className="bg-[#1D1B16] pb-[calc(70px+env(safe-area-inset-bottom))] lg:pb-0">
      {/* Lane marks: the footer is the road the lorries stand on */}
      <div className="h-[3px] w-full bg-[repeating-linear-gradient(to_right,rgba(255,255,255,0.38)_0_26px,transparent_26px_48px)]" aria-hidden="true" />
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-[18px] pb-8 pt-8 sm:grid-cols-2 sm:gap-x-10 xl:grid-cols-[auto_1fr_1fr] lg:px-8 lg:pt-10">
        <div className="flex flex-col items-start gap-5 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between xl:col-span-1 xl:flex-col xl:items-start xl:justify-start">
          <Link href="/" className="flex items-center gap-3 no-underline">
            <Image src="/logo.png" alt="" width={86} height={70} className="h-[52px] w-auto flex-none object-contain" />
            {/* A brighter red than the nav bar: the brand red is hard to read on the dark ground */}
            <span className="whitespace-nowrap text-[18px] font-black leading-none tracking-tight text-[#FF3B30] min-[375px]:text-[22px]">
              SITHUMINA TRANSPORT
            </span>
          </Link>
          <FooterSocialLinks />
        </div>

        <FooterQuickLinks />

        <div>
          <h2 className="m-0 mb-2 text-[15px] font-bold text-white">{en ? "Contact" : "සම්බන්ධ වන්න"}</h2>
          {siteConfig.phoneNumbers.slice(0, 2).map((phone) => {
            const whatsapp = phone.type === "whatsapp";
            return (
              <ContactRow
                key={phone.link}
                icon={whatsapp ? "whatsapp" : "phone"}
                label={whatsapp ? "WhatsApp" : en ? "Call, 24 hours" : "අමතන්න, පැය 24ම"}
                value={phone.display}
                href={phone.link}
                external={whatsapp}
              />
            );
          })}
          <ContactRow icon="pin" label={t.footer.getDirections} value={siteConfig.address} href={siteConfig.directionsUrl} external />
        </div>
      </div>

      <div className="mx-auto w-full max-w-6xl px-[18px] lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 border-0 border-t border-solid border-white/15 py-4 text-[12.5px] text-[#A8A392]">
          <span>
            © {new Date().getFullYear()} {siteConfig.companyName}
          </span>
          <span className="flex gap-5">
            <Link href="/privacy" className="py-1 text-[#A8A392] no-underline hover:text-white">
              {en ? "Privacy" : "පෞද්ගලිකත්වය"}
            </Link>
            <Link href="/terms" className="py-1 text-[#A8A392] no-underline hover:text-white">
              {en ? "Terms" : "කොන්දේසි"}
            </Link>
          </span>
        </div>
      </div>
      </div>
    </footer>
  );
};
