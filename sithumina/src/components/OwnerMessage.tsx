"use client";

import Image from "next/image";
import { useLanguage } from "@/context/LanguageContext";
import { BrushStroke } from "./BrushStroke";
import { Reveal } from "./Reveal";

const TEXT = {
  en: {
    title: "A word from our owner",
    lead: "I started this years ago with a single vehicle. Sithumina is my son's name.",
    body: "What we want to give you is a fast, reliable service that fits what you need. We grow only when our customers are satisfied.",
    name: "Ajith Rohana",
    role: "Owner, Sithumina Transport",
  },
  si: {
    title: "අපේ හිමිකරුගේ අදහස",
    lead: "අවුරුදු ගණනකට කලින් මම මේක පටන් ගත්තේ තනි වාහනයකින්. සිතුමිණ කියන්නේ මගේ පුතාගේ නම.",
    body: "ඔබේ අවශ්‍යතාවට ගැළපෙන, වේගවත්, විශ්වාසදායී සේවයක් දෙන එකයි අපේ බලාපොරොත්තුව. අපේ දියුණුව රැඳී තියෙන්නේ ඔබේ තෘප්තිය මතයි.",
    name: "අජිත් රෝහණ",
    role: "හිමිකරු, සිතුමිණ ට්‍රාන්ස්පෝර්ට්",
  },
};

export function OwnerMessage() {
  const { locale } = useLanguage();
  const text = TEXT[locale];

  return (
    <section id="owner" className="flex flex-col gap-4">
      <h2 className="ui-title lg:!text-[36px]">{text.title}</h2>
      <Reveal>
        <figure className="ui-card m-0 flex flex-col gap-5 !rounded-[28px] p-5 sm:flex-row sm:items-center sm:gap-8 sm:p-7 lg:!rounded-[32px] lg:gap-10 lg:p-9">
          <div className="flex items-end gap-4 sm:block">
            {/* The photo is small, so it is not shown any larger than this */}
            <div className="relative w-[136px] shrink-0 overflow-hidden rounded-[24px] bg-[linear-gradient(to_bottom,#FFE9A8,#FFC20E)] sm:w-[190px] sm:rounded-[28px]">
              <div className="absolute left-1/2 top-[14%] aspect-square w-[92%] -translate-x-1/2 rounded-full bg-[#FFD84D]" />
              <Image src="/owner-ajith-rohana.webp" alt={text.name} width={760} height={825} sizes="190px" className="relative mt-[6%] block h-auto w-full" />
            </div>
            <Caption name={text.name} role={text.role} className="pb-2 sm:hidden" />
          </div>
          <div className="min-w-0">
            <svg viewBox="0 0 40 30" className="mb-2 h-6 w-8 lg:h-8 lg:w-11" fill="#FFC20E" aria-hidden="true">
              <path d="M0 30V17C0 7 5 1 15 0v6c-4 1-6 4-6 8h7v16H0Zm23 0V17C23 7 28 1 38 0v6c-4 1-6 4-6 8h7v16H23Z" />
            </svg>
            <blockquote className="m-0 max-w-2xl">
              <p className="font-head m-0 text-[22px] font-extrabold leading-[1.25] text-[#1D1B16] lg:text-[30px] [html[lang=si]_&]:text-[19px] [html[lang=si]_&]:leading-[1.45] lg:[html[lang=si]_&]:text-[25px]">{text.lead}</p>
              <p className="m-0 mt-3 text-[15px] leading-relaxed text-[#4A4535] lg:text-[17px]">{text.body}</p>
            </blockquote>
            <Caption name={text.name} role={text.role} className="mt-5 hidden sm:block" />
          </div>
        </figure>
      </Reveal>
    </section>
  );
}

function Caption({ name, role, className }: { name: string; role: string; className: string }) {
  return (
    <figcaption className={className}>
      <span className="font-head inline-block text-[23px] font-extrabold leading-tight text-[#1D1B16] lg:text-[27px]">
        {name}
        <BrushStroke className="-mt-0.5 block h-[7px] w-full" />
      </span>
      <span className="mt-1 block text-[13px] leading-snug text-[#6F6A5A] lg:text-[14px]">{role}</span>
    </figcaption>
  );
}
