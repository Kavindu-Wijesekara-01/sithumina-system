import type { Metadata } from "next";
import { siteConfig } from "./site-config";
import { AREA_GROUPS } from "./service-areas";

const { siteUrl, companyName } = siteConfig;
const SHARE_IMAGE = { url: "/img2.jpeg", alt: "Sithumina Transport lorries" };

/** Title, description and the one true address of a page. */
export function pageMetadata(path: string, title: string, description: string): Metadata {
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: companyName, url: path, title, description, images: [SHARE_IMAGE], locale: "en_LK", alternateLocale: "si_LK" },
    twitter: { card: "summary_large_image", title, description, images: [SHARE_IMAGE.url] },
  };
}

/** Pages for signed-in people, which should not turn up in a search. */
export function privateMetadata(path: string, title: string): Metadata {
  return { title: { absolute: `${title} | ${companyName}` }, alternates: { canonical: path }, robots: { index: false, follow: true } };
}

/** What the business is, in the form search engines read (schema.org). */
const BUSINESS = {
  "@context": "https://schema.org",
  "@type": "MovingCompany",
  "@id": `${siteUrl}/#business`,
  name: companyName,
  alternateName: ["සිතුමිණ ට්‍රාන්ස්පෝට්", "සිතුමිණ ට්‍රාන්ස්පෝර්ට්"],
  url: siteUrl,
  logo: `${siteUrl}/logo.png`,
  image: `${siteUrl}/img2.jpeg`,
  description:
    "Lorry hire and goods transport from Kadawatha, Kiribathgoda and Colombo to every district of Sri Lanka: house and office moving, parcels, chilled food, large loads and an A/C bus.",
  founder: { "@type": "Person", name: "Ajith Rohana", alternateName: "අජිත් රෝහණ" },
  telephone: "+94112984984",
  contactPoint: siteConfig.phoneNumbers.map((p) => ({
    "@type": "ContactPoint",
    contactType: "customer service",
    telephone: `+94${p.number.slice(1)}`,
    availableLanguage: ["si", "en"],
  })),
  openingHoursSpecification: {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    opens: "00:00",
    closes: "23:59",
  },
  address: { "@type": "PostalAddress", addressLocality: "Kiribathgoda", addressRegion: "Western Province", addressCountry: "LK" },
  areaServed: [
    { "@type": "Country", name: "Sri Lanka" },
    ...AREA_GROUPS.flatMap((g) => g.places.map((p) => ({ "@type": "City", name: p.en, alternateName: p.si }))),
  ],
  hasOfferCatalog: {
    "@type": "OfferCatalog",
    name: "Transport services",
    itemListElement: [
      "House and office moving",
      "Goods and parcel transport",
      "Lorry hire (Dimo Batta, Maximo, 14 ft to 20 ft)",
      "Freezer lorry transport",
      "Large load transport",
      "A/C bus hire",
    ].map((name) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name } })),
  },
  sameAs: siteConfig.socialLinks.filter((l) => l.key !== "whatsapp").map((l) => l.url),
};

export const BUSINESS_JSON_LD = JSON.stringify(BUSINESS).replace(/</g, "\\u003c");
