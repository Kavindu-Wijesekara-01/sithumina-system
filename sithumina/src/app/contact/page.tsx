"use client";

import React, { useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { siteConfig } from "@/lib/site-config";
import { submitInquiryAction } from "@/actions";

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
    <main className="p-4 lg:p-[24px_32px] flex flex-col gap-6 max-w-4xl">
      <div className="flex flex-col gap-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--y3)] text-[#5B4300] text-xs font-bold w-fit border border-[var(--y2)]">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
          </svg>
          <span>{locale === "en" ? "24/7 Operations Desk" : "24/7 පාරිභෝගික සහාය"}</span>
        </div>
        <h1 className="text-2xl lg:text-3xl font-extrabold text-[var(--ink)]">
          {locale === "en" ? "Contact Details & Support" : "අප හා සම්බන්ධ වන්න"}
        </h1>
        <p className="text-[var(--mut)] text-sm leading-relaxed">
          {locale === "en"
            ? "Reach out for emergency vehicle dispatch, freight rate quotes, or partner inquiries."
            : "හදිසි ප්‍රවාහන අවශ්‍යතා, ගාස්තු විමසීම් හෝ වෙනත් ඕනෑම තොරතුරක් සඳහා අප අමතන්න."}
        </p>
      </div>

      {/* Phone Links */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {siteConfig.phoneNumbers.map((phone, idx) => (
          <a
            key={idx}
            href={phone.link}
            target={phone.type === "whatsapp" ? "_blank" : undefined}
            rel={phone.type === "whatsapp" ? "noopener noreferrer" : undefined}
            className="p-5 rounded-2xl bg-[var(--card)] border border-[var(--line)] hover:border-[#FFC20E] transition-all no-underline shadow-xs flex flex-col gap-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-[var(--ink)]">
                {phone.type === "whatsapp" ? (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
                  </svg>
                ) : (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                  </svg>
                )}
              </span>
              <span className="text-[11px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[var(--y3)] text-[#5B4300]">
                {phone.type === "whatsapp" ? "WhatsApp" : "Hotline"}
              </span>
            </div>
            <span className="text-base font-extrabold text-[var(--ink)]">
              {phone.display} {phone.type === "whatsapp" ? "(WhatsApp)" : ""}
            </span>
            <span className="text-xs text-[var(--mut)]">
              {phone.type === "whatsapp"
                ? locale === "en"
                  ? "Chat on WhatsApp (Instant Reply)"
                  : "වට්ස්ඇප් පණිවිඩයක් එවන්න"
                : locale === "en"
                ? "Tap to call dispatch centre"
                : "ඇමතුමක් ලබාගන්න"}
            </span>
          </a>
        ))}
      </div>

      {/* Interactive Online Inquiry Form */}
      <div className="p-6 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-xs flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-extrabold text-[var(--ink)]">
            {locale === "en" ? "Send an Online Inquiry / Freight Rate Quote" : "ඔබගේ පණිවිඩය එවන්න"}
          </h2>
          <p className="text-xs text-[var(--mut)]">
            {locale === "en"
              ? "Leave your requirements and our coordinator will respond directly."
              : "ඔබගේ ප්‍රවාහන අවශ්‍යතාවය පහතින් ඇතුළත් කරන්න. අපගේ මෙහෙයුම් නිලධාරී ඔබව අමතනු ඇත."}
          </p>
        </div>

        {sentSuccess ? (
          <div className="p-5 rounded-xl bg-[#DDF3E7] text-[#12663A] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="text-xl font-bold">✓</span>
              <span className="text-xs font-bold">
                {locale === "en"
                  ? "Your message has been sent to our dispatch team!"
                  : "ඔබගේ පණිවිඩය සාර්ථකව යොමු කරන ලදී!"}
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
              <div className="flex flex-col gap-1">
                <label htmlFor="contact-name" className="text-xs font-bold text-[var(--ink)]">
                  {locale === "en" ? "Your Name" : "ඔබගේ නම"} *
                </label>
                <input
                  id="contact-name"
                  name="name"
                  required
                  type="text"
                  autoComplete="name"
                  value={inquiry.name}
                  onChange={(e) => setInquiry({ ...inquiry, name: e.target.value })}
                  className="p-2.5 text-xs rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] outline-none focus:border-[#FFC20E]"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="contact-phone" className="text-xs font-bold text-[var(--ink)]">
                  {locale === "en" ? "Phone Number" : "දුරකථන අංකය"} *
                </label>
                <input
                  id="contact-phone"
                  name="phone"
                  required
                  type="tel"
                  autoComplete="tel"
                  value={inquiry.phone}
                  onChange={(e) => setInquiry({ ...inquiry, phone: e.target.value })}
                  className="p-2.5 text-xs rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] outline-none focus:border-[#FFC20E]"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="contact-type" className="text-xs font-bold text-[var(--ink)]">
                  {locale === "en" ? "Inquiry Type" : "වර්ගය"}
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
                  className="p-2.5 text-xs rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] outline-none focus:border-[#FFC20E]"
                >
                  <option value="quote">Freight Rate Quote</option>
                  <option value="support">Active Trip Support</option>
                  <option value="general">Fleet Partnership / Other</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="contact-message" className="text-xs font-bold text-[var(--ink)]">
                {locale === "en" ? "Message / Details" : "පණිවිඩය"} *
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
                className="p-2.5 text-xs rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] outline-none focus:border-[#FFC20E]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="py-3 px-6 rounded-xl bg-[var(--y)] text-[#26231B] font-extrabold text-xs cursor-pointer hover:opacity-90 transition-all self-start disabled:opacity-50"
            >
              {submitting
                ? "Submitting..."
                : locale === "en"
                ? "Submit Inquiry"
                : "පණිවිඩය යවන්න"}
            </button>
          </form>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-xs flex flex-col gap-2">
          <h2 className="text-base font-bold text-[var(--ink)] flex items-center gap-1.5">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            <span>{locale === "en" ? "Head Office & Main Depot" : "ප්‍රධාන කාර්යාලය සහ අංගනය"}</span>
          </h2>
          <p className="text-xs text-[var(--mut)] leading-relaxed">
            Sithumina Transport Logistics Hub,<br />
            No. 142/A, Kandy Road, Peliyagoda,<br />
            Western Province, Sri Lanka.
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-xs flex flex-col gap-2">
          <h2 className="text-base font-bold text-[var(--ink)] flex items-center gap-1.5">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <span>{locale === "en" ? "Operating Hours" : "සේවා වේලාවන්"}</span>
          </h2>
          <p className="text-xs text-[var(--mut)] leading-relaxed">
            {locale === "en"
              ? "Live Tracking: 24 Hours / 7 Days a week"
              : "සජීවී ලුහුබැඳීම: දවසේ පැය 24 පුරා"}<br />
            {locale === "en"
              ? "Customer Dispatch Desk: Open 24 Hours"
              : "මෙහෙයුම් මධ්‍යස්ථානය: පැය 24 පුරා විවෘතයි"}
          </p>
        </div>
      </div>
    </main>
  );
}
