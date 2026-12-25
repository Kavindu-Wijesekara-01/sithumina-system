"use client";

import React from "react";
import EmployeePortal from "@/components/EmployeePortal";
import { PageBody, PageHeader } from "@/components/PageHeader";
import { useLanguage } from "@/context/LanguageContext";

/** Lorry owners sign in here; the My Account page is for customers only. */
export default function ManagePage() {
  const { locale } = useLanguage();
  return (
    <main className="w-full">
      <PageHeader first={locale === "en" ? "Lorry" : "ලොරි"} last={locale === "en" ? "owners." : "හිමිකරුවන්."} truck="leyland-box" />
      <PageBody>
        <EmployeePortal locale={locale} />
      </PageBody>
    </main>
  );
}
