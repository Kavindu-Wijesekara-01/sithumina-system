"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { PageBody, PageHeader } from "@/components/PageHeader";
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
    <div className="flex flex-col gap-3 text-[#26231B]">
      <p className="m-0 text-[15px] font-medium">
        {locale === "en"
          ? "Send your police clearance certificate on WhatsApp."
          : "ඔබගේ පොලිස් නිෂ්කාශන වාර්තාව WhatsApp මගින් එවන්න"}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <a
          href={WHATSAPP_LINK}
          target="_blank"
          rel="noopener noreferrer"
          className="ui-btn !bg-[#128C4A] !text-white"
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
    <main className="w-full">
      <PageHeader first={locale === "en" ? "Register" : "ඔබේ ලොරිය"} last={locale === "en" ? "your lorry." : "එක් කරන්න."} truck="leyland-box" />
      <PageBody className="!max-w-4xl">
      {!submittedId && (
        <p className="m-0 text-[15px] text-[#5F5B4E]">
          {locale === "en" ? "Get hires across the island. 20% commission on each completed hire." : "දිවයින පුරා ගමන් ලබාගන්න. අවසන් වූ සෑම ගමනකටම 20% කොමිස් මුදලක් අය වේ."}{" "}
          <Link href="/manage" className="font-bold text-[#1D1B16] underline underline-offset-4">
            {locale === "en" ? "Already registered? Sign in" : "දැනටමත් ලියාපදිංචිද? ඇතුළු වන්න"}
          </Link>
        </p>
      )}

      {submittedId ? (
        <div className="p-8 sm:p-10 rounded-3xl bg-[var(--card)] border border-[#1E9E5A] flex flex-col items-center text-center gap-4 shadow-sm animate-in fade-in duration-300">
          <div className="w-16 h-16 rounded-full bg-[#DDF3E7] text-[#12663A] grid place-items-center text-3xl font-black">
            ✓
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[var(--ink)]">
            {locale === "en" ? "We have your details." : "ඔබේ විස්තර ලැබුණා."}
          </h2>
          <div className="p-3 px-5 rounded-2xl bg-[var(--bg)] border border-[var(--line)] text-xs font-mono text-[var(--ink)]">
            Registration ID: <span className="font-bold text-[#1E9E5A]">{submittedId}</span>
          </div>
          <p className="m-0 max-w-lg text-[15px] text-[#5F5B4E]">
            {locale === "en"
              ? "We will check them and call you. After approval, sign in with your NIC number on the owner page."
              : "අපි ඒවා පරීක්ෂා කර ඔබට කතා කරනවා. අනුමත වූ පසු, හිමිකරු පිටුවෙන් හැඳුනුම්පත් අංකය දමා ඇතුළු වන්න."}
          </p>
          <div className="max-w-lg w-full text-left">
            <PoliceCertificateNotice locale={locale} />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={() => setSubmittedId(null)}
              className="ui-btn"
            >
              {locale === "en" ? "Register another" : "තවත් එකක්"}
            </button>
            <Link
              href="/manage"
              className="ui-btn-plain"
            >
              {locale === "en" ? "Owner page" : "හිමිකරු පිටුව"}
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          {/* Section 1: Owner / Driver Information */}
          <div className="ui-card p-5 lg:p-7 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <span className="h-8 w-8 flex-none rounded-full bg-[#FFC20E] text-[#1D1B16] font-bold text-[15px] grid place-items-center">
                1
              </span>
              <h2 className="ui-title">
                {locale === "en" ? "Owner" : "හිමිකරු"}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex flex-col">
                <label htmlFor="reg-owner-name" className="ui-label">
                  {locale === "en" ? "Full name" : "සම්පූර්ණ නම"}
                </label>
                <input
                  id="reg-owner-name"
                  name="ownerName"
                  required
                  type="text"
                  autoComplete="name"
                  value={form.ownerName}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                  className="ui-field"
                />
              </div>

              <div className="flex flex-col">
                <label htmlFor="reg-phone" className="ui-label">
                  {locale === "en" ? "Phone" : "දුරකථන අංකය"}
                </label>
                <input
                  id="reg-phone"
                  name="phone"
                  required
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="ui-field"
                />
              </div>

              <div className="flex flex-col">
                <label htmlFor="reg-nic" className="ui-label">
                  <span>{locale === "en" ? "NIC" : "හැඳුනුම්පත් අංකය"}</span>
                </label>
                <input
                  id="reg-nic"
                  name="idNumber"
                  required
                  type="text"
                  value={form.idNumber}
                  onChange={(e) => setForm({ ...form, idNumber: e.target.value })}
                  className="ui-field"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Vehicle Specifications */}
          <div className="ui-card p-5 lg:p-7 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <span className="h-8 w-8 flex-none rounded-full bg-[#FFC20E] text-[#1D1B16] font-bold text-[15px] grid place-items-center">
                2
              </span>
              <h2 className="ui-title">
                {locale === "en" ? "Lorry" : "ලොරිය"}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex flex-col">
                <label htmlFor="reg-plate" className="ui-label">
                  {locale === "en" ? "Number plate" : "වාහන අංකය"}
                </label>
                <input
                  id="reg-plate"
                  name="plateNumber"
                  required
                  type="text"
                  value={form.plateNumber}
                  onChange={(e) => setForm({ ...form, plateNumber: e.target.value.toUpperCase() })}
                  className="ui-field"
                />
              </div>

              <div className="flex flex-col">
                <label htmlFor="reg-type" className="ui-label">
                  {locale === "en" ? "Type" : "වර්ගය"}
                </label>
                <input
                  id="reg-type"
                  name="vehicleType"
                  required
                  type="text"
                  value={form.vehicleType}
                  onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
                  className="ui-field"
                />
              </div>

              <div className="flex flex-col">
                <label htmlFor="reg-base-city" className="ui-label">
                  <span>{locale === "en" ? "Base city" : "ප්‍රධාන නගරය"}</span>
                </label>
                <input
                  id="reg-base-city"
                  name="baseCity"
                  required
                  type="text"
                  list="sri-lanka-cities-list"
                  value={form.baseCity}
                  onChange={(e) => setForm({ ...form, baseCity: e.target.value })}
                  className="ui-field"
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
              <div className="flex flex-col">
                <label htmlFor="reg-max-weight" className="ui-label">
                  {locale === "en" ? "Weight (optional)" : "බර (අනිවාර්ය නැත)"}
                </label>
                <input
                  id="reg-max-weight"
                  name="maxWeight"
                  type="text"
                  value={form.maxWeight}
                  onChange={(e) => setForm({ ...form, maxWeight: e.target.value })}
                  className="ui-field"
                />
              </div>

              <div className="flex flex-col">
                <label htmlFor="reg-capacity" className="ui-label">
                  {locale === "en" ? "Payload (optional)" : "ධාරිතාව (අනිවාර්ය නැත)"}
                </label>
                <input
                  id="reg-capacity"
                  name="capacity"
                  type="text"
                  value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                  className="ui-field"
                />
              </div>

              <div className="flex flex-col">
                <label htmlFor="reg-dimensions" className="ui-label">
                  {locale === "en" ? "Cargo size (optional)" : "ප්‍රමාණය (අනිවාර්ය නැත)"}
                </label>
                <input
                  id="reg-dimensions"
                  name="dimensions"
                  type="text"
                  value={form.dimensions}
                  onChange={(e) => setForm({ ...form, dimensions: e.target.value })}
                  className="ui-field"
                />
              </div>
            </div>
          </div>

          {/* Section 3: 3 Vehicle Photos Upload */}
          <div className="ui-card p-5 lg:p-7 flex flex-col gap-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="h-8 w-8 flex-none rounded-full bg-[#FFC20E] text-[#1D1B16] font-bold text-[15px] grid place-items-center">
                  3
                </span>
                <h2 className="ui-title">
                  {locale === "en" ? "Three photos" : "ඡායාරූප 3ක්"}
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              {/* Photo 1: Front */}
              <div className="flex min-w-0 flex-col gap-2">
                <span className="ui-label">
                  {locale === "en" ? "Front" : "ඉදිරිපස"}
                </span>
                {photoFront ? (
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-[var(--line)] group">
                    <img src={photoFront} alt="Lorry Front" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotoFront("")}
                      className="absolute top-1.5 right-1.5 px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {locale === "en" ? "Remove" : "ඉවත් කරන්න"}
                    </button>
                  </div>
                ) : (
                  <label className="aspect-[4/3] rounded-xl border-2 border-dashed border-[var(--line)] hover:border-[#FFC20E] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer p-1 bg-[#FBFAF6]">
                    <span className="ui-label">
                      {locale === "en" ? "Add photo" : "ඡායාරූපය දමන්න"}
                    </span>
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
              <div className="flex min-w-0 flex-col gap-2">
                <span className="ui-label">
                  {locale === "en" ? "Side" : "පැත්ත"}
                </span>
                {photoSide ? (
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-[var(--line)] group">
                    <img src={photoSide} alt="Lorry Side" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotoSide("")}
                      className="absolute top-1.5 right-1.5 px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {locale === "en" ? "Remove" : "ඉවත් කරන්න"}
                    </button>
                  </div>
                ) : (
                  <label className="aspect-[4/3] rounded-xl border-2 border-dashed border-[var(--line)] hover:border-[#FFC20E] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer p-1 bg-[#FBFAF6]">
                    <span className="ui-label">
                      {locale === "en" ? "Add photo" : "ඡායාරූපය දමන්න"}
                    </span>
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
              <div className="flex min-w-0 flex-col gap-2">
                <span className="ui-label">
                  {locale === "en" ? "Back" : "පිටුපස"}
                </span>
                {photoBack ? (
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-[var(--line)] group">
                    <img src={photoBack} alt="Lorry Rear" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotoBack("")}
                      className="absolute top-1.5 right-1.5 px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {locale === "en" ? "Remove" : "ඉවත් කරන්න"}
                    </button>
                  </div>
                ) : (
                  <label className="aspect-[4/3] rounded-xl border-2 border-dashed border-[var(--line)] hover:border-[#FFC20E] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer p-1 bg-[#FBFAF6]">
                    <span className="ui-label">
                      {locale === "en" ? "Add photo" : "ඡායාරූපය දමන්න"}
                    </span>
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
          <div className="ui-card p-5 lg:p-7 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <span className="h-8 w-8 flex-none rounded-full bg-[#FFC20E] text-[#1D1B16] font-bold text-[15px] grid place-items-center">
                4
              </span>
              <h2 className="ui-title">
                {locale === "en" ? "Police certificate" : "පොලිස් වාර්තාව"}
              </h2>
            </div>
            <PoliceCertificateNotice locale={locale} />
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={submitting}
            className="ui-btn-dark min-h-[56px]"
          >
            {submitting ? (
              <>
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>
                  {locale === "en" ? "Sending..." : "යවමින්..."}
                </span>
              </>
            ) : (
              <span>
                {locale === "en" ? "Send" : "යවන්න"}
              </span>
            )}
          </button>
        </form>
      )}
      </PageBody>
    </main>
  );
}
