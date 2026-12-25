"use client";

import React from "react";
import { useLanguage } from "@/context/LanguageContext";
import { PageBody, PageHeader } from "@/components/PageHeader";

export default function PrivacyPage() {
  const { locale } = useLanguage();

  return (
    <main className="w-full">
      <PageHeader first={locale === "en" ? "Your" : "ඔබේ"} last={locale === "en" ? "privacy." : "පෞද්ගලිකත්වය."} />
      <PageBody className="!max-w-3xl">
      <div className="ui-card flex flex-col gap-6 p-5 lg:p-7 text-sm text-[var(--ink)] leading-relaxed">
        <section className="flex flex-col gap-1.5">
          <h2 className="ui-title">
            {locale === "en" ? "1. Information We Collect" : "1. අප එක්රැස් කරන තොරතුරු"}
          </h2>
          <p className="m-0 text-[15px] leading-relaxed text-[#5F5B4E]">
            {locale === "en"
              ? "We collect consignment details, pickup/drop-off coordinates, customer telephone numbers, and driver GPS telematics to provide accurate freight dispatch."
              : "නිවැරදි භාණ්ඩ ප්‍රවාහන සේවාවක් ලබාදීම සඳහා අපි පැටවුම්/බෑමේ ස්ථාන, පාරිභෝගික දුරකථන අංක සහ රියදුරු GPS දත්ත ලබාගන්නෙමු."}
          </p>
        </section>

        <section className="flex flex-col gap-1.5">
          <h2 className="ui-title">
            {locale === "en" ? "2. How Live GPS Data is Used" : "2. සජීවී GPS දත්ත භාවිතය"}
          </h2>
          <p className="m-0 text-[15px] leading-relaxed text-[#5F5B4E]">
            {locale === "en"
              ? "GPS signals emitted from verified driver transponders are used strictly to calculate transit times, verify route progress, and display live map locations for cargo tracking."
              : "රියදුරු GPS සංඥා භාවිතා කරනු ලබන්නේ භාණ්ඩ ගමනාන්තය සහ ගමන් වේලාව නිරීක්ෂණය කිරීමට පමණි."}
          </p>
        </section>

        <section className="flex flex-col gap-1.5">
          <h2 className="ui-title">
            {locale === "en" ? "3. Contact Us Regarding Privacy" : "3. විමසීම් සඳහා"}
          </h2>
          <p className="m-0 text-[15px] leading-relaxed text-[#5F5B4E]">
            {locale === "en"
              ? "For data inquiries, contact us at info@sithuminatransport.lk or call our customer desk at 0112 984 984."
              : "ඕනෑම විමසීමක් සඳහා info@sithuminatransport.lk හෝ 0112 984 984 අමතන්න."}
          </p>
        </section>
      </div>
      </PageBody>
    </main>
  );
}
