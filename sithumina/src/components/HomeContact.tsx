"use client";

import React from "react";
import { useLanguage } from "@/context/LanguageContext";
import { CountUp, Reveal } from "./Reveal";

/** Company figures, counted up as they scroll into view. */
export function HomeStats() {
  const { t } = useLanguage();
  const stats = [
    { to: 25, suffix: "", decimals: 0, label: t.stats?.districtsLabel || "Districts covered" },
    { to: 500, suffix: "+", decimals: 0, label: t.stats?.tripsLabel || "Trips completed" },
    { to: 4.8, suffix: "", decimals: 1, star: true, label: t.stats?.ratingLabel || "Customer rating" },
  ];

  return (
    <Reveal className="px-[18px] lg:px-0">
      <dl className="m-0 grid grid-cols-3 divide-x divide-[#EDE8D6] rounded-[28px] bg-white py-5 shadow-[0_1px_2px_rgba(38,35,27,0.05),0_14px_32px_-18px_rgba(38,35,27,0.25)] lg:py-8">
        {stats.map((s) => (
          <div key={s.label} className="flex min-w-0 flex-col-reverse items-center justify-end gap-1.5 px-2 text-center">
            <dt className="text-[11.5px] leading-snug text-[#6F6A5A] lg:text-[14px]">{s.label}</dt>
            <dd className="font-head m-0 flex items-center gap-1 text-[34px] font-extrabold leading-none text-[#26231B] lg:text-[54px]">
              <CountUp to={s.to} suffix={s.suffix} decimals={s.decimals} />
              {s.star && (
                <svg className="h-[15px] w-[15px] lg:h-6 lg:w-6" viewBox="0 0 24 24" fill="#E09A00" aria-hidden="true">
                  <path d="M12 2l3 6.800 7.400.700-5.600 4.900 1.700 7.300L12 17.900l-6.500 3.800 1.700-7.300L1.600 9.500 9 8.800z" />
                </svg>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Reveal>
  );
}
