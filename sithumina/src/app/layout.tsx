import type { Metadata, Viewport } from "next";
import { Gemunu_Libre, Plus_Jakarta_Sans, Noto_Sans_Sinhala } from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/context/LanguageContext";
import { AuthProvider } from "@/context/AuthContext";
import { AppShell } from "@/components/AppShell";
import { siteConfig } from "@/lib/site-config";
import { BUSINESS_JSON_LD, pageMetadata } from "@/lib/seo";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  style: ["normal", "italic"],
  display: "swap",
});

const notoSinhala = Noto_Sans_Sinhala({
  variable: "--font-noto-sinhala",
  subsets: ["sinhala"],
  weight: ["400", "500", "600", "700", "800", "900"],
  display: "swap",
});

// Headlines: signboard-style letters that cover both English and Sinhala
const gemunu = Gemunu_Libre({
  variable: "--font-gemunu",
  subsets: ["latin"],
  weight: ["600", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.siteUrl),
  ...pageMetadata(
    "/",
    "Sithumina Transport | Lorry Hire and Goods Transport in Sri Lanka",
    "Hire a lorry in Colombo, Kadawatha, Gampaha or anywhere in Sri Lanka, 24 hours. House moving, goods, freezer and 20 ft lorries. සිතුමිණ ට්‍රාන්ස්පෝර්ට් - 0112 984 984."
  ),
  authors: [{ name: "Sithumina Transport" }],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFC20E",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="light"
      style={{ colorScheme: "light" }}
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${notoSinhala.variable} ${gemunu.variable}`}
    >
      <body
        suppressHydrationWarning
        className={`${plusJakarta.variable} ${notoSinhala.variable} ${gemunu.variable} antialiased bg-[var(--bg)] text-[var(--ink)] min-h-screen flex flex-col`}
      >
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: BUSINESS_JSON_LD }} />
        <LanguageProvider>
          <AuthProvider>
            <AppShell>{children}</AppShell>
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
