"use client";

import { useLanguage } from "@/context/LanguageContext";
import { siteConfig } from "@/lib/site-config";
import styles from "./PhoneBar.module.css";

/** The call and WhatsApp numbers in one white bar. Sizes are multiples of --u, which the parent sets. */
export function PhoneBar({ className = "" }: { className?: string }) {
  const { locale } = useLanguage();
  return (
    <div className={`grid grid-cols-2 rounded-full bg-white p-[calc(var(--u)*6)] shadow-[0_10px_28px_-14px_rgba(38,35,27,0.45)] ${className}`}>
      {siteConfig.phoneNumbers.slice(0, 2).map((phone) => {
        const whatsapp = phone.type === "whatsapp";
        const label = whatsapp ? "WhatsApp" : (locale === "en" ? "Call" : "අමතන්න");
        return (
          <a
            key={phone.link}
            href={phone.link}
            target={whatsapp ? "_blank" : undefined}
            rel={whatsapp ? "noopener noreferrer" : undefined}
            aria-label={`${label} ${phone.display}`}
            className="relative isolate flex h-[calc(var(--u)*48)] min-w-0 items-center gap-[calc(var(--u)*8)] rounded-full text-[#1D1B16] no-underline active:bg-[#F3F1EA]"
          >
            <span
              className={`${styles.wave} relative flex h-[calc(var(--u)*44)] w-[calc(var(--u)*44)] flex-none items-center justify-center rounded-full ${whatsapp ? "bg-[#128C4A] text-white" : "bg-[#FFC20E]"}`}
            >
              {whatsapp ? (
                <svg className="h-[calc(var(--u)*22)] w-[calc(var(--u)*22)]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2a10 10 0 0 0-8.6 15L2 22l5.1-1.3A10 10 0 1 0 12 2zm5.2 13.9c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.2-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8s.7-2 .9-2.3c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .6l-.4.6c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2 1.1 1 2 1.3 2.3 1.4.3.1.4.1.6-.1l.8-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.1.1.7-.1 1.3z" />
                </svg>
              ) : (
                <svg className="h-[calc(var(--u)*20)] w-[calc(var(--u)*20)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z" />
                </svg>
              )}
            </span>
            <span className="min-w-0">
              <span className="block text-[length:calc(var(--u)*11.5)] font-medium leading-tight text-[#6F6A5A]">{label}</span>
              <span className="block whitespace-nowrap text-[length:calc(var(--u)*14.5)] font-bold leading-tight tracking-[-0.01em]">{phone.display}</span>
            </span>
          </a>
        );
      })}
    </div>
  );
}
