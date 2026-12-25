"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useLanguage } from "@/context/LanguageContext";
import { PageBody, PageHeader } from "@/components/PageHeader";
import { CountUp, Reveal } from "@/components/Reveal";

// ---------------------------------------------------------------------------
// SEO: structured data (JSON-LD) – tells Google which cities we serve
// TODO: replace SITE_URL (and add streetAddress / geo if you have them)
// ---------------------------------------------------------------------------
const SITE_URL = "https://www.yourdomain.lk";

const SERVICE_AREAS = [
  "Kiribathgoda",
  "Kadawatha",
  "Colombo",
  "Kelaniya",
  "Wattala",
  "Ragama",
  "Ja-Ela",
  "Peliyagoda",
  "Mabola",
  "Hendala",
  "Gampaha",
  "Maharagama",
  "Nugegoda",
  "Dehiwala",
  "Mount Lavinia",
  "Moratuwa",
  "Kottawa",
  "Malabe",
  "Battaramulla",
  "Negombo",
];

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": ["LocalBusiness", "MovingCompany"],
  "@id": `${SITE_URL}/#business`,
  name: "Sithumina Transport",
  alternateName: [
    "Sithumina Transports",
    "Kiribathgoda Transport",
    "Kadawatha Transport",
    "Colombo Lorry",
  ],
  url: `${SITE_URL}/about`,
  image: `${SITE_URL}/img2.jpeg`,
  description:
    "Kiribathgoda transport, Kadawatha transport and Colombo cargo transport service. Lorry hire, house and office moving, refrigerated trucks and A/C passenger buses available 24 hours a day across Sri Lanka.",
  telephone: ["+94112984984", "+94755984984"],
  openingHoursSpecification: {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ],
    opens: "00:00",
    closes: "23:59",
  },
  address: {
    "@type": "PostalAddress",
    addressLocality: "Kiribathgoda",
    addressRegion: "Western Province",
    addressCountry: "LK",
  },
  areaServed: SERVICE_AREAS.map((name) => ({
    "@type": "City",
    name,
  })),
  hasOfferCatalog: {
    "@type": "OfferCatalog",
    name: "Transport Services",
    itemListElement: [
      "House and office moving",
      "Cargo and parcel transport",
      "Lorry hire (Buddy, Dimo Batta, Maximo)",
      "Freezer / refrigerated transport",
      "Passenger bus and tour transport",
    ].map((n) => ({
      "@type": "Offer",
      itemOffered: { "@type": "Service", name: n },
    })),
  },
};

/** What we carry, each with a lorry from the fleet that suits the job. */
const SERVICES = [
  { src: "/vehicles/isuzu-box-14ft-v2.webp", en: ["House and office", "moving."], si: ["ගෙවල් සහ කාර්යාල", "මාරු කිරීම."] },
  { src: "/vehicles/hino-box-17ft-v2.webp", en: ["Goods and", "parcels."], si: ["භාණ්ඩ සහ", "පාර්සල්."] },
  { src: "/vehicles/freezer-box-v2.webp", en: ["Frozen and chilled", "food."], si: ["ශීත කළ", "ආහාර."] },
  { src: "/vehicles/heavy-20ft-box-v2.webp", en: ["Large", "loads."], si: ["විශාල", "බර."] },
];

const VEHICLES = [
  { src: "/vehicles/dimo-batta.webp", name: "Dimo Batta", en: "Small loads", si: "කුඩා බර" },
  { src: "/vehicles/maximo-box.webp", name: "Maximo", en: "Medium loads", si: "මධ්‍යම බර" },
  { src: "/vehicles/bolero-box.webp", name: "Bolero", en: "Medium loads", si: "මධ්‍යම බර" },
  { src: "/vehicles/leyland-box.webp", name: "Ashok Leyland", en: "Large loads", si: "විශාල බර" },
];

const STATS = [
  { to: 200, suffix: "+", en: "vehicles", si: "වාහන" },
  { to: 9, suffix: "", en: "provinces", si: "පළාත්" },
  { to: 24, suffix: "h", en: "every day", si: "සෑම දිනකම" },
];

// All 12 authentic fleet images from the public directory (img1 to img11 .jpeg, img12 .png)
const FLEET_GALLERY = [
  { id: 1, src: "/img1.jpeg", alt: "Sithumina Transport JAC box lorry - Kiribathgoda lorry and Colombo lorry hire" },
  { id: 2, src: "/img2.jpeg", alt: "Sithumina Transport fleet lineup - Kadawatha transport and Kiribathgoda transport" },
  { id: 3, src: "/img3.jpeg", alt: "Sithumina Transport highway freight convoy - Colombo cargo transport" },
  { id: 4, src: "/img4.jpeg", alt: "Sithumina Transport Maxximo city truck - Kadawatha lorry service" },
  { id: 5, src: "/img5.jpeg", alt: "Sithumina Transport covered delivery carriers - Kiribathgoda cargo transport" },
  { id: 6, src: "/img6.jpeg", alt: "Sithumina Transport express cargo units - Colombo transport service" },
  { id: 7, src: "/img7.jpeg", alt: "Sithumina Transport inter-provincial freight - Colombo, Kelaniya and Wattala" },
  { id: 8, src: "/img8.jpeg", alt: "Sithumina Transport luxury passenger coach - Kiribathgoda and Colombo bus hire" },
  { id: 9, src: "/img9.jpeg", alt: "Sithumina Transport Toyota Coaster A/C bus - Kadawatha tours and events" },
  { id: 10, src: "/img10.jpeg", alt: "Sithumina Transport heavy Eicher container lorry - Colombo cargo transport" },
  { id: 11, src: "/img11.jpeg", alt: "Sithumina Transport heavy cargo truck - Kiribathgoda lorry hire" },
  { id: 12, src: "/img12.png", alt: "Sithumina Transport executive bus interior - Colombo passenger transport" },
];

export default function AboutPage() {
  const { locale } = useLanguage();
  const en = locale === "en";
  const [selectedImageIndex, setSelectedImageIndex] = useState<number | null>(null);

  const openLightbox = (index: number) => setSelectedImageIndex(index);
  const closeLightbox = () => setSelectedImageIndex(null);

  const prevImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (selectedImageIndex === null) return;
    setSelectedImageIndex((prev) =>
      prev === null ? 0 : (prev - 1 + FLEET_GALLERY.length) % FLEET_GALLERY.length
    );
  };

  const nextImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (selectedImageIndex === null) return;
    setSelectedImageIndex((prev) =>
      prev === null ? 0 : (prev + 1) % FLEET_GALLERY.length
    );
  };

  return (
    <main className="w-full" id="about-content">
      {/* SEO: JSON-LD structured data (invisible, no UI impact) */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />

      <PageHeader first={en ? "About" : "අප"} last={en ? "Sithumina." : "ගැන."} truck="jac-box" />
      <PageBody className="!gap-9 lg:!gap-12">
        <p className="m-0 max-w-2xl text-[17px] leading-relaxed text-[#3D392C] lg:text-[19px]">
          {en
            ? "Lorry transport from Kiribathgoda, Kadawatha and Colombo to every part of Sri Lanka, day and night."
            : "කිරිබත්ගොඩ, කඩවත සහ කොළඹ සිට දිවයිනේ ඕනෑම තැනකට, දිවා රෑ දෙකේම ලොරි ප්‍රවාහන සේවාව."}
        </p>

        <dl className="ui-card m-0 grid grid-cols-3 divide-x divide-[#EDE8D6] py-5 lg:py-8">
          {STATS.map((s) => (
            <div key={s.en} className="flex flex-col-reverse items-center gap-1 text-center">
              <dt className="text-[13px] text-[#6F6A5A] lg:text-[15px]">{en ? s.en : s.si}</dt>
              <dd className="font-head m-0 text-[36px] font-extrabold leading-none text-[#1D1B16] lg:text-[54px]">
                <CountUp to={s.to} suffix={s.suffix} decimals={0} />
              </dd>
            </div>
          ))}
        </dl>

        <section id="services" className="flex flex-col gap-4">
          <h2 className="ui-title lg:!text-[36px]">{en ? "What we carry" : "අපි ගෙන යන දේ"}</h2>
          {/* Each lorry has no background: it stands on its card and rises above the top edge */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4 lg:gap-x-6">
            {SERVICES.map((item, index) => {
              const [first, last] = en ? item.en : item.si;
              return (
                <Reveal key={item.src} delay={index * 90} className="h-full">
                  <article className="group flex h-full flex-col">
                    <Image
                      src={item.src}
                      alt=""
                      width={900}
                      height={576}
                      sizes="(max-width: 1023px) 52vw, 300px"
                      className="pointer-events-none relative z-10 aspect-[900/576] h-auto w-full object-contain object-bottom drop-shadow-[0_14px_16px_rgba(38,35,27,0.2)] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 motion-reduce:transition-none"
                    />
                    <div className="ui-card -mt-[36%] flex-1 !rounded-[24px] px-4 pb-4 pt-[40%] lg:px-5 lg:pb-5">
                      <h3 className="font-head m-0 text-[#1D1B16]">
                        <span className="block text-[16px] font-semibold leading-[1.2] text-[#4A4535] sm:text-[20px] [html[lang=si]_&]:text-[14px] sm:[html[lang=si]_&]:text-[18px] lg:[html[lang=si]_&]:text-[17px]">{first}</span>
                        <span className="block text-[29px] font-extrabold leading-[1.05] sm:text-[38px] [html[lang=si]_&]:text-[22px] sm:[html[lang=si]_&]:text-[30px] [html[lang=si]_&]:leading-[1.3] lg:[html[lang=si]_&]:text-[28px]">{last}</span>
                      </h3>
                    </div>
                  </article>
                </Reveal>
              );
            })}
          </div>
        </section>

        <section id="vehicles" className="flex flex-col gap-4">
          <h2 className="ui-title lg:!text-[36px]">{en ? "Our lorries" : "අපේ ලොරි"}</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
            {VEHICLES.map((item) => (
              <article key={item.src} className="ui-card !rounded-[24px] p-4">
                <Image src={item.src} alt={item.name} width={900} height={570} sizes="(max-width: 1023px) 45vw, 240px" className="aspect-[900/576] h-auto w-full object-contain" />
                <h3 className="font-head m-0 mt-2 text-[21px] font-extrabold leading-tight text-[#1D1B16]">{item.name}</h3>
                <p className="m-0 text-[13px] text-[#6F6A5A]">{en ? item.en : item.si}</p>
              </article>
            ))}
          </div>
          <Link href="/book-vehicle" className="ui-btn-dark sm:self-start">
            {en ? "Book a vehicle" : "වාහනයක් වෙන්කරන්න"}
          </Link>
        </section>

        <section id="fleet-gallery" className="flex flex-col gap-4">
          <h2 className="ui-title lg:!text-[36px]">{en ? "On the road" : "අපේ ගමන්"}</h2>
          <div className="grid grid-cols-3 gap-2 lg:grid-cols-6 lg:gap-3">
            {FLEET_GALLERY.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openLightbox(index)}
                aria-label={en ? `Open photo ${index + 1}` : `ඡායාරූපය ${index + 1} විවෘත කරන්න`}
                className="relative aspect-square cursor-pointer overflow-hidden rounded-[18px] border-0 bg-[#E8E6DF] p-0"
              >
                <Image src={item.src} alt={item.alt} fill sizes="(max-width: 1023px) 33vw, 180px" className="object-cover" />
              </button>
            ))}
          </div>
        </section>
      </PageBody>

      {/* Full-size photo */}
      {selectedImageIndex !== null && (
        <div
          className="fixed inset-0 z-[10000] bg-black/95 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
          onClick={closeLightbox}
          role="dialog"
          aria-modal="true"
        >
          {/* Close button */}
          <button
            type="button"
            onClick={closeLightbox}
            aria-label="Close"
            className="absolute top-4 right-4 z-50 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-xl font-bold cursor-pointer border-0 transition-colors"
          >
            ✕
          </button>

          {/* Prev button */}
          <button
            type="button"
            onClick={prevImage}
            aria-label="Previous Image"
            className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-50 w-11 h-11 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center text-xl font-bold cursor-pointer border-0 transition-colors"
          >
            ‹
          </button>

          {/* Next button */}
          <button
            type="button"
            onClick={nextImage}
            aria-label="Next Image"
            className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-50 w-11 h-11 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center text-xl font-bold cursor-pointer border-0 transition-colors"
          >
            ›
          </button>

          {/* Image Container */}
          <div
            className="relative max-w-5xl w-full h-[70vh] sm:h-[80vh] flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <Image
              src={FLEET_GALLERY[selectedImageIndex].src}
              alt={FLEET_GALLERY[selectedImageIndex].alt}
              fill
              className="object-contain"
              priority
            />
          </div>

          {/* Counter pill */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-black/60 text-white/90 text-xs font-mono font-bold border border-white/20">
            {selectedImageIndex + 1} / {FLEET_GALLERY.length}
          </div>
        </div>
      )}
    </main>
  );
}