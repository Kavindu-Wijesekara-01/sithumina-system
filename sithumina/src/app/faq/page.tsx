"use client";

import React, { useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { PageBody, PageHeader } from "@/components/PageHeader";

interface FAQItem {
  qEn: string;
  qSi: string;
  aEn: string;
  aSi: string;
}

const FAQS: FAQItem[] = [
  {
    qEn: "How do I book a lorry?",
    qSi: "ලොරියක් වෙන්කරන්නේ කොහොමද?",
    aEn: "Choose a lorry, fill in the short form and send it. You can also call us at any time.",
    aSi: "ලොරියක් තෝරා, කෙටි පෝරමය පුරවා එවන්න. ඕනෑම වේලාවක අපට අමතන්නත් පුළුවන්.",
  },
  {
    qEn: "How do I see my bookings?",
    qSi: "මගේ වෙන්කිරීම් බලන්නේ කොහොමද?",
    aEn: "Open My Account and enter the phone number you booked with.",
    aSi: "මගේ ගිණුම විවෘත කර, වෙන්කළ දුරකථන අංකය ඇතුළත් කරන්න.",
  },
  {
    qEn: "Why is a return load cheaper?",
    qSi: "ආපසු එන ලොරියක ගාස්තුව අඩු ඇයි?",
    aEn: "After a delivery the lorry comes back empty. Using that trip costs less.",
    aSi: "බඩු භාර දුන් පසු ලොරිය හිස්ව ආපසු එනවා. ඒ ගමන යොදාගත් විට ගාස්තුව අඩුයි.",
  },
  {
    qEn: "Can I register my own lorry?",
    qSi: "මගේ ලොරිය ලියාපදිංචි කරන්න පුළුවන්ද?",
    aEn: "Yes. Fill in the Register vehicle form and we will check your details.",
    aSi: "ඔව්. වාහන ලියාපදිංචි පෝරමය පුරවන්න, අපි විස්තර පරීක්ෂා කරනවා.",
  },
];

export default function FAQPage() {
  const { locale } = useLanguage();
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <main className="w-full">
      <PageHeader first={locale === "en" ? "Your questions," : "ඔබේ ප්‍රශ්න,"} last={locale === "en" ? "answered." : "පිළිතුරු."} truck="isuzu-box-14ft" />
      <PageBody className="!max-w-3xl">
      <div className="flex flex-col gap-3">
        {FAQS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div
              key={idx}
              className="ui-card overflow-hidden !rounded-[22px]"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIdx(isOpen ? null : idx)}
                className="flex w-full cursor-pointer items-center justify-between gap-4 border-0 bg-transparent p-5 text-left text-[16px] font-bold leading-snug text-[#26231B]"
              >
                <span>{locale === "en" ? item.qEn : item.qSi}</span>
                <span className="text-[24px] font-bold leading-none">
                  {isOpen ? "−" : "+"}
                </span>
              </button>
              {isOpen && (
                <div className="px-5 pb-5 text-[15px] leading-relaxed text-[#5F5B4E]">
                  {locale === "en" ? item.aEn : item.aSi}
                </div>
              )}
            </div>
          );
        })}
      </div>
      </PageBody>
    </main>
  );
}
