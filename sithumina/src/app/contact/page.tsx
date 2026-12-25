"use client";

import React, { useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { siteConfig } from "@/lib/site-config";
import { submitInquiryAction } from "@/actions";
import { PageBody, PageHeader } from "@/components/PageHeader";
import { PhoneBar } from "@/components/PhoneBar";

export default function ContactPage() {
  const { locale } = useLanguage();
  const [submitting, setSubmitting] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [inquiry, setInquiry] = useState({
    name: "",
    phone: "",
    message: "",
    type: "quote" as "quote" | "support" | "general",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await submitInquiryAction(inquiry);
      if (res.success) {
        setSentSuccess(true);
        setInquiry({
          name: "",
          phone: "",
          message: "",
          type: "quote",
        });
      } else {
        alert(res.error || "Failed to submit inquiry. Please call our hotline.");
      }
    } catch (err) {
      console.error("Inquiry error:", err);
      alert("Failed to submit inquiry. Please call our hotline.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="w-full">
      <PageHeader first={locale === "en" ? "Talk to us," : "අප හා"} last={locale === "en" ? "day or night." : "කතා කරන්න."} truck="hino-box-17ft" />
      <PageBody>
      <PhoneBar className="max-w-[420px] [--u:min(1px,calc(100vw/390))]" />

      {/* Interactive Online Inquiry Form */}
      <div className="ui-card p-5 lg:p-7 flex flex-col gap-4">
        <h2 className="ui-title">{locale === "en" ? "Send a message" : "පණිවිඩයක් එවන්න"}</h2>

        {sentSuccess ? (
          <div className="p-5 rounded-xl bg-[#DDF3E7] text-[#12663A] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="text-xl font-bold">✓</span>
              <span className="text-xs font-bold">
                {locale === "en"
                  ? "Message sent."
                  : "පණිවිඩය ලැබුණා."}
              </span>
            </div>
            <button
              onClick={() => setSentSuccess(false)}
              className="text-xs font-bold underline bg-transparent border-0 cursor-pointer text-[#12663A]"
            >
              {locale === "en" ? "Send Another" : "තවත් පණිවිඩයක්"}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col">
                <label htmlFor="contact-name" className="ui-label">
                  {locale === "en" ? "Name" : "නම"}
                </label>
                <input
                  id="contact-name"
                  name="name"
                  required
                  type="text"
                  autoComplete="name"
                  value={inquiry.name}
                  onChange={(e) => setInquiry({ ...inquiry, name: e.target.value })}
                  className="ui-field"
                />
              </div>

              <div className="flex flex-col">
                <label htmlFor="contact-phone" className="ui-label">
                  {locale === "en" ? "Phone" : "දුරකථන අංකය"}
                </label>
                <input
                  id="contact-phone"
                  name="phone"
                  required
                  type="tel"
                  autoComplete="tel"
                  value={inquiry.phone}
                  onChange={(e) => setInquiry({ ...inquiry, phone: e.target.value })}
                  className="ui-field"
                />
              </div>

              <div className="flex flex-col">
                <label htmlFor="contact-type" className="ui-label">
                  {locale === "en" ? "About" : "කාරණය"}
                </label>
                <select
                  id="contact-type"
                  name="type"
                  value={inquiry.type}
                  onChange={(e) =>
                    setInquiry({
                      ...inquiry,
                      type: e.target.value as "quote" | "support" | "general",
                    })
                  }
                  className="ui-field"
                >
                  <option value="quote">{locale === "en" ? "Price" : "මිල"}</option>
                  <option value="support">{locale === "en" ? "My trip" : "මගේ ගමන"}</option>
                  <option value="general">{locale === "en" ? "Other" : "වෙනත්"}</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col">
              <label htmlFor="contact-message" className="ui-label">
                {locale === "en" ? "Message" : "පණිවිඩය"}
              </label>
              <textarea
                id="contact-message"
                name="message"
                required
                rows={3}
                value={inquiry.message}
                onChange={(e) =>
                  setInquiry({ ...inquiry, message: e.target.value })
                }
                className="ui-field"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="ui-btn-dark sm:self-start"
            >
              {submitting
                ? "..."
                : locale === "en"
                ? "Send"
                : "යවන්න"}
            </button>
          </form>
        )}
      </div>

      <div className="ui-card overflow-hidden">
        <iframe
          title={locale === "en" ? "Office on the map" : "කාර්යාලය සිතියමේ"}
          src={siteConfig.officeEmbedMapUrl}
          className="block h-[220px] w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="m-0 text-[15px] font-medium text-[#26231B]">{siteConfig.address}</p>
          <a href={siteConfig.directionsUrl} target="_blank" rel="noopener noreferrer" className="ui-btn flex-none">
            {locale === "en" ? "Directions" : "මාර්ගය බලන්න"}
          </a>
        </div>
      </div>
      </PageBody>
    </main>
  );
}
