"use client";

import React from "react";
import { useLanguage } from "@/context/LanguageContext";
import { PageBody, PageHeader } from "@/components/PageHeader";

export default function TermsPage() {
  const { locale } = useLanguage();

  return (
    <main className="w-full">
      <PageHeader first={locale === "en" ? "Our" : "අපේ"} last={locale === "en" ? "terms." : "කොන්දේසි."} />
      <PageBody className="!max-w-3xl">
      <div className="ui-card flex flex-col gap-6 p-5 lg:p-7 text-sm text-[var(--ink)] leading-relaxed">
        <section className="flex flex-col gap-1.5">
          <h2 className="ui-title">
            {locale === "en" ? "1. Lorry Bookings & Carriage" : "1. ප්‍රවාහන වෙන්කිරීම්"}
          </h2>
          <p className="m-0 text-[15px] leading-relaxed text-[#5F5B4E]">
            {locale === "en"
              ? "All freight bookings arranged through Sithumina Transport connect registered consignors with independent transport contractors. Vehicle capacity and weight limits must comply with national road transport regulations."
              : "සිතුමිණ ප්‍රවාහන සේවාව හරහා සිදුකරන සියලුම වෙන්කිරීම් ජාතික මාර්ග ආරක්ෂණ සහ බර සීමා නීතිරීතිවලට යටත් වේ."}
          </p>
        </section>

        <section className="flex flex-col gap-1.5">
          <h2 className="ui-title">
            {locale === "en" ? "2. Cancellation & Empty Returns" : "2. අවලංගු කිරීම්"}
          </h2>
          <p className="m-0 text-[15px] leading-relaxed text-[#5F5B4E]">
            {locale === "en"
              ? "Discounted empty return trips require timely pickup to ensure driver routing is preserved. Cancellations within 2 hours of scheduled departure may be subject to a nominal dispatch fee."
              : "ආපසු එන හිස් ලොරි වෙන්කිරීම් නියමිත වේලාවට පැටවීම සිදුකළ යුතුය."}
          </p>
        </section>
      </div>
      </PageBody>
    </main>
  );
}
