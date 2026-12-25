"use client";

import Image from "next/image";
import { useLanguage } from "@/context/LanguageContext";
import { BrushStroke } from "./BrushStroke";
import { Reveal } from "./Reveal";

const TEXT = {
  en: {
    title: "A word from our owner",
    lead: "I started this years ago with a single vehicle. Sithumina is my son's name.",
    body: [
      "Today our lorries carry homes, offices, shop goods, chilled food and large loads to every district of Sri Lanka, day and night. The work has grown, but the aim is the same as on the first day: to give every customer a quality service.",
      "Every customer needs something different. So we listen first, send the lorry that suits the load, and let you know the price before you pay. We look after your goods as if they were our own, and we want them to arrive quickly and safely.",
      "We grow only when our customers are satisfied. Your trust is what brought us this far, and it is what will take us further. Thank you for travelling with us.",
    ],
    name: "Ajith Rohana",
    role: "Owner, Sithumina Transport",
  },
  si: {
    title: "අපේ හිමිකරුගේ අදහස",
    lead: "අවුරුදු ගණනකට කලින් මම මේක පටන් ගත්තේ තනි වාහනයකින්. සිතුමිණ කියන්නේ මගේ පුතාගේ නම.",
    body: [
      "අද අපේ ලොරි ගෙවල්, කාර්යාල, කඩ බඩු, ශීත කළ ආහාර සහ විශාල බර ලංකාවේ සෑම දිස්ත්‍රික්කයකටම දිවා රෑ ගෙන යනවා. වැඩ වැඩි වුණත් අරමුණ පළවෙනි දවසේ වගේමයි: හැම පාරිභෝගිකයෙකුටම ගුණාත්මක සේවයක් දෙන එක.",
      "හැමෝගෙම අවශ්‍යතාව එක වගේ නැහැ. ඒ නිසා අපි මුලින්ම ඔබට සවන් දෙනවා, බරට ගැළපෙන ලොරිය එවනවා, ගෙවන්න කලින් මිල දැනුම් දෙනවා. ඔබේ බඩු අපේම බඩු වගේ බලාගෙන, වේගයෙන් සහ ආරක්ෂිතව ගෙනත් දෙන එකයි අපට ඕන.",
      "අපේ දියුණුව රැඳී තියෙන්නේ පාරිභෝගිකයාගේ තෘප්තිය මතයි. අපිව මෙතනට ගෙනාවේ ඔබේ විශ්වාසය, ඉස්සරහටත් අරගෙන යන්නේ ඒකමයි. අපත් එක්ක ගමන් කරන ඔබට ස්තුතියි.",
    ],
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
        {/* The photo has no backdrop: he stands at the bottom corner of the card */}
        <figure className="ui-card relative m-0 !rounded-[28px] !bg-[#FFF1C2] lg:!rounded-[36px] sm:flex sm:items-end">
          <div className="hidden shrink-0 self-end overflow-hidden rounded-bl-[28px] sm:block lg:rounded-bl-[36px]">
            <Portrait name={text.name} className="w-[210px] lg:w-[250px]" />
          </div>
          <div className="min-w-0 p-5 pb-0 sm:py-8 sm:pl-6 sm:pr-8 lg:py-11 lg:pl-8 lg:pr-12">
            <svg viewBox="0 0 40 30" className="mb-2 h-6 w-8 lg:h-8 lg:w-11" fill="#FFC20E" aria-hidden="true">
              <path d="M0 30V17C0 7 5 1 15 0v6c-4 1-6 4-6 8h7v16H0Zm23 0V17C23 7 28 1 38 0v6c-4 1-6 4-6 8h7v16H23Z" />
            </svg>
            <blockquote className="m-0">
              <p className="font-head m-0 text-[22px] font-extrabold leading-[1.25] text-[#1D1B16] lg:text-[30px] [html[lang=si]_&]:text-[19px] [html[lang=si]_&]:leading-[1.45] lg:[html[lang=si]_&]:text-[25px]">{text.lead}</p>
              {text.body.map((part) => (
                <p key={part} className="m-0 mt-3 text-[15px] leading-relaxed text-[#4A4535] lg:text-[17px]">{part}</p>
              ))}
            </blockquote>
            <Caption name={text.name} role={text.role} className="mt-6 hidden sm:block" />
          </div>
          <div className="flex items-end gap-3 overflow-hidden rounded-bl-[28px] pr-4 pt-2 sm:hidden">
            <Portrait name={text.name} className="w-[165px] shrink-0" />
            <Caption name={text.name} role={text.role} className="min-w-0 pb-7" />
          </div>
        </figure>
      </Reveal>
    </section>
  );
}

/** The original photo is small, so it is not shown much larger than it is. */
function Portrait({ name, className }: { name: string; className: string }) {
  return (
    <Image src="/owner-ajith-rohana-v2.webp" alt={name} width={700} height={735} sizes="250px" className={`block h-auto drop-shadow-[0_4px_10px_rgba(38,35,27,0.18)] ${className}`} />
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
