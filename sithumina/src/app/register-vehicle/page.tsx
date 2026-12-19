"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { registerVehicleAction } from "@/actions";
import { SRI_LANKA_CITIES } from "@/lib/sri-lanka-routes";
import { compressImageFileToDataUrl } from "@/lib/image-compress";

/** Applicants send their Police Clearance Certificate here for verification. */
const WHATSAPP_DISPLAY = "075 598 4984";
const WHATSAPP_LINK = "https://wa.me/94755984984";

const EMPTY_FORM = {
  ownerName: "",
  phone: "",
  idNumber: "",
  plateNumber: "",
  vehicleType: "",
  baseCity: "",
  maxWeight: "",
  capacity: "",
  dimensions: "",
};

/** The notice, shown on the form and again once it has been submitted. */
function PoliceCertificateNotice({ locale }: { locale: string }) {
  return (
    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col gap-3 text-amber-950">
      <p className="m-0 text-sm font-bold">
        {locale === "en"
          ? "Send your Police Clearance Certificate on WhatsApp"
          : "ඔබගේ පොලිස් නිෂ්කාශන වාර්තාව WhatsApp මගින් එවන්න"}
      </p>
      <p className="m-0 text-xs leading-relaxed">
        {locale === "en"
          ? "Please send a copy of your Police Clearance Certificate (පොලිස් නිෂ්කාශන වාර්තාව / Police Certificate) to our official WhatsApp number for verification."
          : "ඔබගේ පොලිස් නිෂ්කාශන වාර්තාවේ (Police Certificate) පිටපතක් සත්‍යාපනය සඳහා අපගේ නිල WhatsApp අංකයට එවන්න."}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <a
          href={WHATSAPP_LINK}
          target="_blank"
          rel="noopener noreferrer"
          className="px-4 py-2 rounded-xl bg-[#1E9E5A] hover:bg-[#178048] text-white text-xs font-bold no-underline transition-colors"
        >
          {locale === "en" ? "Send on WhatsApp" : "WhatsApp මගින් එවන්න"}
        </a>
        <a
          href={WHATSAPP_LINK}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-base font-black text-amber-950 no-underline"
        >
          {WHATSAPP_DISPLAY}
        </a>
      </div>
    </div>
  );
}

export default function RegisterVehiclePage() {
  const { locale } = useLanguage();
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  // Every box starts empty
  const [form, setForm] = useState(EMPTY_FORM);

  // 3 Vehicle Photos
  const [photoFront, setPhotoFront] = useState<string>("");
  const [photoSide, setPhotoSide] = useState<string>("");
  const [photoBack, setPhotoBack] = useState<string>("");

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert(locale === "en" ? "Please select an image file." : "කරුණාකර ඡායාරූප ගොනුවක් තෝරන්න.");
      return;
    }

    compressImageFileToDataUrl(file).then((compressed) => {
      if (compressed) setter(compressed);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.idNumber.trim()) {
      alert(
        locale === "en"
          ? "National ID Number (NIC) is required."
          : "ජාතික හැඳුනුම්පත් අංකය (ID Number) අනිවාර්ය වේ."
      );
      return;
    }

    if (!photoFront && !photoSide && !photoBack) {
      alert(
        locale === "en"
          ? "Please upload at least 1-3 clear photos of your lorry."
          : "කරුණාකර ඔබගේ වාහනයේ පැහැදිලි ඡායාරූප ලබා දෙන්න."
      );
      return;
    }

    const imagesList = [photoFront, photoSide, photoBack].filter(Boolean);

    setSubmitting(true);
    try {
      const res = await registerVehicleAction({
        ownerName: form.ownerName,
        phone: form.phone,
        idNumber: form.idNumber,
        plateNumber: form.plateNumber,
        vehicleType: form.vehicleType,
        baseCity: form.baseCity,
        maxWeight: form.maxWeight,
        capacity: form.capacity,
        dimensions: form.dimensions,
        images: imagesList,
      });

      if (res.success) {
        setSubmittedId(res.data.id);
        setForm(EMPTY_FORM);
        setPhotoFront("");
        setPhotoSide("");
        setPhotoBack("");
      } else {
        alert(
          res.error ||
            (locale === "en"
              ? "Failed to save registration to database. Please call our hotline."
              : "ලියාපදිංචිය සුරැකීමට නොහැකි විය. කරුණාකර දුරකථනයෙන් අමතන්න.")
        );
      }
    } catch (err) {
      console.error("Registration error:", err);
      alert(
        locale === "en"
          ? "Failed to save registration. Please check your connection."
          : "ලියාපදිංචිය සුරැකීමට නොහැකි විය."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="p-4 lg:p-[24px_32px] flex flex-col gap-6 max-w-4xl mx-auto w-full">
      {/* Header Banner */}
      <div className="flex flex-col gap-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--y3)] text-[#5B4300] text-xs font-bold w-fit border border-[var(--y2)]">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="1" y="3" width="15" height="13" />
            <polygon points="16,8 20,8 23,11 23,16 16,16 16,8" />
            <circle cx="5.5" cy="18.5" r="2.5" />
            <circle cx="18.5" cy="18.5" r="2.5" />
          </svg>
          <span>
            {locale === "en"
              ? "Outside Partner Lorries Registration"
              : "පිටින් සම්බන්ධ වන ලොරි (Outside Lorries) ලියාපදිංචිය"}
          </span>
        </div>
        <h1 className="text-2xl lg:text-3xl font-black text-[var(--ink)]">
          {locale === "en" ? "Register Your Outside Lorry" : "ඔබගේ ලොරිය ලියාපදිංචි කරන්න"}
        </h1>
        <p className="text-[var(--mut)] text-sm leading-relaxed">
          {locale === "en"
            ? "Connect your outside lorry with Sithumina Transport to receive island-wide cargo bookings, with a 20% commission per completed hire."
            : "සිතුමිණ ට්‍රාන්ස්පෝර්ට් පද්ධතිය සමඟ පිටින් සම්බන්ධ වන ලොරි හිමිකරුවන් සඳහා වන ලියාපදිංචි පෝරමය. අවසන් වූ සෑම Hire එකකින්ම 20% කොමිස් ක්‍රමය යටතේ සෘජු Bookings ලබාගන්න."}
        </p>
      </div>

      {submittedId ? (
        <div className="p-8 sm:p-10 rounded-3xl bg-[var(--card)] border border-[#1E9E5A] flex flex-col items-center text-center gap-4 shadow-sm animate-in fade-in duration-300">
          <div className="w-16 h-16 rounded-full bg-[#DDF3E7] text-[#12663A] grid place-items-center text-3xl font-black">
            ✓
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[var(--ink)]">
            {locale === "en"
              ? "Lorry Registration Submitted for Admin Approval!"
              : "වාහන ලියාපදිංචිය සාර්ථකව පද්ධතියට යොමු විය!"}
          </h2>
          <div className="p-3 px-5 rounded-2xl bg-[var(--bg)] border border-[var(--line)] text-xs font-mono text-[var(--ink)]">
            Registration ID: <span className="font-bold text-[#1E9E5A]">{submittedId}</span>
          </div>
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 max-w-lg text-left flex flex-col gap-1.5">
            <span className="font-bold">
              {locale === "en" ? "Next Steps & Activation:" : "මීළඟ පියවර සහ සක්‍රීය කිරීම:"}
            </span>
            <p>
              {locale === "en"
                ? "1. Our Admin team will verify your vehicle details and your Police Clearance Certificate."
                : "1. අපගේ පරිපාලක මණ්ඩලය (Admin) ඔබගේ වාහන විස්තර සහ පොලිස් නිෂ්කාශන වාර්තාව පරීක්ෂා කර අනුමත කරනු ඇත."}
            </p>
            <p>
              {locale === "en"
                ? "2. Upon approval, your vehicle is published to the live fleet with your base location."
                : "2. අනුමත වූ පසු, ඔබගේ වාහනය පද්ධතියේ 'Individual Lorry' කොටසට ඔබ ඇතුළත් කළ Base Location එක සමඟ එක් වේ."}
            </p>
            <p>
              {locale === "en"
                ? "3. You can log in to My Account → Employee Login using your National ID Number (NIC) to manage your balance, duty availability, and top-ups. Your balance starts at Rs. 0."
                : "3. ඔබගේ ජාතික හැඳුනුම්පත් අංකය (ID Number) භාවිත කර My Account → Employee Login ඔස්සේ පිවිස ශේෂය, Available/Unavailable තත්ත්වය සහ Top-up කළමනාකරණය කළ හැකිය."}
            </p>
          </div>
          <div className="max-w-lg w-full text-left">
            <PoliceCertificateNotice locale={locale} />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={() => setSubmittedId(null)}
              className="px-5 py-2.5 rounded-xl bg-[var(--y)] text-[#26231B] font-bold text-xs cursor-pointer hover:opacity-90 shadow-xs"
            >
              {locale === "en" ? "Register Another Lorry" : "තවත් වාහනයක් ලියාපදිංචි කරන්න"}
            </button>
            <Link
              href="/login"
              className="px-5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--line)] text-xs font-bold text-[var(--ink)] hover:bg-[var(--y3)] transition-all no-underline"
            >
              {locale === "en" ? "Go to Employee Login" : "Employee Login වෙත යන්න"}
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          {/* Section 1: Owner / Driver Information */}
          <div className="p-6 rounded-3xl bg-[var(--card)] border border-[var(--line)] shadow-xs flex flex-col gap-4">
            <div className="flex items-center gap-2 pb-2 border-b border-[var(--line)]">
              <span className="w-6 h-6 rounded-full bg-[var(--y)] text-[#26231B] font-black text-xs grid place-items-center">
                1
              </span>
              <h2 className="text-sm font-black text-[var(--ink)] uppercase tracking-wide">
                {locale === "en"
                  ? "Owner & Driver Details / අයිතිකරුගේ හා රියදුරුගේ විස්තර"
                  : "අයිතිකරුගේ / රියදුරුගේ විස්තර"}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="reg-owner-name" className="text-xs font-bold text-[var(--ink)]">
                  {locale === "en" ? "Owner / Driver Full Name" : "හිමිකරුගේ / රියදුරුගේ නම"} *
                </label>
                <input
                  id="reg-owner-name"
                  name="ownerName"
                  required
                  type="text"
                  autoComplete="name"
                  value={form.ownerName}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                  className="p-3 text-sm rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] focus:outline-none focus:border-[#FFC20E]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="reg-phone" className="text-xs font-bold text-[var(--ink)]">
                  {locale === "en" ? "Contact Mobile Phone" : "දුරකථන අංකය"} *
                </label>
                <input
                  id="reg-phone"
                  name="phone"
                  required
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="p-3 text-sm rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] focus:outline-none focus:border-[#FFC20E]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="reg-nic" className="text-xs font-bold text-[var(--ink)] flex items-center justify-between">
                  <span>{locale === "en" ? "National ID Number (NIC)" : "හැඳුනුම්පත් අංකය (ID)"} *</span>
                </label>
                <input
                  id="reg-nic"
                  name="idNumber"
                  required
                  type="text"
                  value={form.idNumber}
                  onChange={(e) => setForm({ ...form, idNumber: e.target.value })}
                  className="p-3 text-sm rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] focus:outline-none focus:border-[#FFC20E] font-mono"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Vehicle Specifications */}
          <div className="p-6 rounded-3xl bg-[var(--card)] border border-[var(--line)] shadow-xs flex flex-col gap-4">
            <div className="flex items-center gap-2 pb-2 border-b border-[var(--line)]">
              <span className="w-6 h-6 rounded-full bg-[var(--y)] text-[#26231B] font-black text-xs grid place-items-center">
                2
              </span>
              <h2 className="text-sm font-black text-[var(--ink)] uppercase tracking-wide">
                {locale === "en"
                  ? "Vehicle Specifications / වාහනයේ තාක්ෂණික විස්තර"
                  : "වාහනයේ විස්තර (Weight, Payload & Dimensions)"}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="reg-plate" className="text-xs font-bold text-[var(--ink)]">
                  {locale === "en" ? "Vehicle Number Plate" : "වාහන අංකය"} *
                </label>
                <input
                  id="reg-plate"
                  name="plateNumber"
                  required
                  type="text"
                  value={form.plateNumber}
                  onChange={(e) => setForm({ ...form, plateNumber: e.target.value.toUpperCase() })}
                  className="p-3 text-sm rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] focus:outline-none focus:border-[#FFC20E] font-mono font-bold"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="reg-type" className="text-xs font-bold text-[var(--ink)]">
                  {locale === "en" ? "Vehicle Type" : "වාහන වර්ගය"} *
                </label>
                <input
                  id="reg-type"
                  name="vehicleType"
                  required
                  type="text"
                  value={form.vehicleType}
                  onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
                  className="p-3 text-sm rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] focus:outline-none focus:border-[#FFC20E]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="reg-base-city" className="text-xs font-bold text-[var(--ink)] flex items-center justify-between">
                  <span>{locale === "en" ? "Operation Base (City)" : "ප්‍රධාන නගරය (Base City)"} *</span>
                  <span className="text-[10px] text-[var(--mut)]">Outside Lorry Location</span>
                </label>
                <input
                  id="reg-base-city"
                  name="baseCity"
                  required
                  type="text"
                  list="sri-lanka-cities-list"
                  value={form.baseCity}
                  onChange={(e) => setForm({ ...form, baseCity: e.target.value })}
                  className="p-3 text-sm rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] focus:outline-none focus:border-[#FFC20E]"
                />
                <datalist id="sri-lanka-cities-list">
                  {Object.keys(SRI_LANKA_CITIES).map((c) => {
                    const label = c.charAt(0).toUpperCase() + c.slice(1);
                    return <option key={c} value={label} />;
                  })}
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="reg-max-weight" className="text-xs font-bold text-[var(--ink)]">
                  {locale === "en" ? "Vehicle Max Gross Weight" : "වාහනයේ බර (Weight)"}
                </label>
                <input
                  id="reg-max-weight"
                  name="maxWeight"
                  type="text"
                  value={form.maxWeight}
                  onChange={(e) => setForm({ ...form, maxWeight: e.target.value })}
                  className="p-3 text-sm rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] focus:outline-none focus:border-[#FFC20E]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="reg-capacity" className="text-xs font-bold text-[var(--ink)]">
                  {locale === "en" ? "Max Payload / Capacity" : "උපරිම පැටවුම් ධාරිතාව (Payload)"}
                </label>
                <input
                  id="reg-capacity"
                  name="capacity"
                  type="text"
                  value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                  className="p-3 text-sm rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] focus:outline-none focus:border-[#FFC20E]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="reg-dimensions" className="text-xs font-bold text-[var(--ink)]">
                  {locale === "en" ? "Cargo Dimensions (L × W × H)" : "ලොරියේ මානයන් (Dimensions)"}
                </label>
                <input
                  id="reg-dimensions"
                  name="dimensions"
                  type="text"
                  value={form.dimensions}
                  onChange={(e) => setForm({ ...form, dimensions: e.target.value })}
                  className="p-3 text-sm rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] focus:outline-none focus:border-[#FFC20E]"
                />
              </div>
            </div>
          </div>

          {/* Section 3: 3 Vehicle Photos Upload */}
          <div className="p-6 rounded-3xl bg-[var(--card)] border border-[var(--line)] shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--line)] flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[var(--y)] text-[#26231B] font-black text-xs grid place-items-center">
                  3
                </span>
                <h2 className="text-sm font-black text-[var(--ink)] uppercase tracking-wide">
                  {locale === "en"
                    ? "Vehicle Photos (3 Required) / වාහනයේ ඡායාරූප 3ක්"
                    : "වාහනයේ ඡායාරූප 3ක් Upload කිරීම"}
                </h2>
              </div>
              <span className="text-[11px] text-[var(--mut)]">
                {locale === "en" ? "Front, Side & Rear/Cargo views" : "ඉදිරිපස, පැති සහ පිටුපස ඡායාරූප"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Photo 1: Front */}
              <div className="flex flex-col gap-2 p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)]">
                <span className="text-xs font-bold text-[var(--ink)]">
                  {locale === "en" ? "1. Front View (ඉදිරිපස)" : "1. ඉදිරිපස ඡායාරූපය"} *
                </span>
                {photoFront ? (
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-[var(--line)] group">
                    <img src={photoFront} alt="Lorry Front" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotoFront("")}
                      className="absolute top-1.5 right-1.5 px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      ✕ Remove
                    </button>
                  </div>
                ) : (
                  <label className="aspect-[4/3] rounded-xl border-2 border-dashed border-[var(--line)] hover:border-[#FFC20E] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer p-3 transition-colors bg-white/50">
                    <span className="text-xs font-bold text-[var(--ink)]">
                      {locale === "en" ? "Upload Front Photo" : "ඉදිරිපස ඡායාරූපය"}
                    </span>
                    <span className="text-[10px] text-[var(--mut)]">PNG / JPG</span>
                    <input
                      id="reg-photo-front"
                      name="photoFront"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageUpload(e, setPhotoFront)}
                    />
                  </label>
                )}
              </div>

              {/* Photo 2: Side */}
              <div className="flex flex-col gap-2 p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)]">
                <span className="text-xs font-bold text-[var(--ink)]">
                  {locale === "en" ? "2. Side View (පැති පෙනුම)" : "2. පැති ඡායාරූපය"} *
                </span>
                {photoSide ? (
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-[var(--line)] group">
                    <img src={photoSide} alt="Lorry Side" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotoSide("")}
                      className="absolute top-1.5 right-1.5 px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      ✕ Remove
                    </button>
                  </div>
                ) : (
                  <label className="aspect-[4/3] rounded-xl border-2 border-dashed border-[var(--line)] hover:border-[#FFC20E] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer p-3 transition-colors bg-white/50">
                    <span className="text-xs font-bold text-[var(--ink)]">
                      {locale === "en" ? "Upload Side Photo" : "පැති ඡායාරූපය"}
                    </span>
                    <span className="text-[10px] text-[var(--mut)]">PNG / JPG</span>
                    <input
                      id="reg-photo-side"
                      name="photoSide"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageUpload(e, setPhotoSide)}
                    />
                  </label>
                )}
              </div>

              {/* Photo 3: Rear / Cargo */}
              <div className="flex flex-col gap-2 p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)]">
                <span className="text-xs font-bold text-[var(--ink)]">
                  {locale === "en" ? "3. Cargo / Rear View (පිටුපස)" : "3. පිටුපස / භාණ්ඩ රඳවනය"} *
                </span>
                {photoBack ? (
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-[var(--line)] group">
                    <img src={photoBack} alt="Lorry Rear" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotoBack("")}
                      className="absolute top-1.5 right-1.5 px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      ✕ Remove
                    </button>
                  </div>
                ) : (
                  <label className="aspect-[4/3] rounded-xl border-2 border-dashed border-[var(--line)] hover:border-[#FFC20E] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer p-3 transition-colors bg-white/50">
                    <span className="text-xs font-bold text-[var(--ink)]">
                      {locale === "en" ? "Upload Rear Photo" : "පිටුපස ඡායාරූපය"}
                    </span>
                    <span className="text-[10px] text-[var(--mut)]">PNG / JPG</span>
                    <input
                      id="reg-photo-back"
                      name="photoBack"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageUpload(e, setPhotoBack)}
                    />
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Section 4: Police Clearance Certificate */}
          <div className="p-6 rounded-3xl bg-[var(--card)] border border-[var(--line)] shadow-xs flex flex-col gap-4">
            <div className="flex items-center gap-2 pb-2 border-b border-[var(--line)]">
              <span className="w-6 h-6 rounded-full bg-[var(--y)] text-[#26231B] font-black text-xs grid place-items-center">
                4
              </span>
              <h2 className="text-sm font-black text-[var(--ink)] uppercase tracking-wide">
                {locale === "en"
                  ? "Police Clearance Certificate / පොලිස් නිෂ්කාශන වාර්තාව"
                  : "පොලිස් නිෂ්කාශන වාර්තාව"}
              </h2>
            </div>
            <PoliceCertificateNotice locale={locale} />
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={submitting}
            className="py-4 px-6 rounded-2xl bg-[var(--y)] hover:bg-[#e6ad00] text-[#26231B] font-black text-sm cursor-pointer transition-all shadow-md disabled:opacity-50 flex items-center justify-center gap-2 text-base"
          >
            {submitting ? (
              <>
                <div className="w-5 h-5 border-2 border-[#26231B] border-t-transparent rounded-full animate-spin" />
                <span>
                  {locale === "en"
                    ? "Submitting Vehicle Registration..."
                    : "ලියාපදිංචි කිරීම යොමු වෙමින් පවතී..."}
                </span>
              </>
            ) : (
              <span>
                {locale === "en" ? "Submit Lorry Registration" : "ලොරිය ලියාපදිංචි කරන්න"}
              </span>
            )}
          </button>
        </form>
      )}
    </main>
  );
}
