"use client";

import { useLanguage } from "@/context/LanguageContext";
import { AREA_GROUPS } from "@/lib/service-areas";
import { Reveal } from "./Reveal";

/**
 * The towns we serve. Every name is shown in both languages, so people searching
 * in either one (and search engines, which read the English page) can find it.
 */
export function ServiceAreas() {
  const { locale } = useLanguage();
  const en = locale === "en";

  return (
    <section id="areas" className="flex flex-col gap-4 lg:gap-6">
      <div>
        <h2 className="ui-title lg:!text-[36px]">{en ? "Lorry transport near you" : "ඔබ අසලම ලොරි ට්‍රාන්ස්පෝර්ට්"}</h2>
        <p className="m-0 mt-2 max-w-2xl text-[15px] leading-relaxed text-[#4A4535] lg:text-[17px]">
          {en
            ? "Sithumina Transport hires out Dimo Batta, Maximo, freezer and 20 ft lorries with a driver, 24 hours a day."
            : "සිතුමිණ ට්‍රාන්ස්පෝර්ට් වෙතින් Dimo Batta, Maximo, ශීතකරණ සහ අඩි 20 ලොරි රියදුරු සමඟ පැය 24 පුරාම."}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-5">
        {AREA_GROUPS.map((group, index) => {
          const { title, text } = en ? group.en : group.si;
          return (
            <Reveal key={group.id} delay={(index % 2) * 90} className="h-full">
              <article className="ui-card h-full !rounded-[24px] p-5 lg:!rounded-[32px] lg:p-7">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFC20E] text-[#1D1B16]" aria-hidden="true">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21Z" />
                      <circle cx="12" cy="9.5" r="2.5" />
                    </svg>
                  </span>
                  <div>
                    <h3 className="font-head m-0 text-[21px] font-extrabold leading-tight text-[#1D1B16] lg:text-[26px] [html[lang=si]_&]:text-[18px] lg:[html[lang=si]_&]:text-[22px]">{title}</h3>
                    <p className="m-0 mt-1 text-[14px] leading-snug text-[#6F6A5A] lg:text-[15px]">{text}</p>
                  </div>
                </div>
                <ul className="m-0 mt-4 flex list-none flex-wrap gap-2 p-0">
                  {group.places.map((p) => (
                    <li key={p.en} className="rounded-[12px] bg-[#F4F1E6] px-3 py-1.5 leading-tight">
                      <span lang={en ? "en" : "si"} className="block text-[14px] font-bold text-[#1D1B16]">{en ? p.en : p.si}</span>
                      <span lang={en ? "si" : "en"} className="block text-[11.5px] text-[#6F6A5A]">{en ? p.si : p.en}</span>
                    </li>
                  ))}
                </ul>
              </article>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
