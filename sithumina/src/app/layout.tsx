import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Noto_Sans_Sinhala } from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/context/LanguageContext";
import { AuthProvider } from "@/context/AuthContext";
import { AppShell } from "@/components/AppShell";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const notoSinhala = Noto_Sans_Sinhala({
  variable: "--font-noto-sinhala",
  subsets: ["sinhala"],
  weight: ["400", "500", "600", "700", "800", "900"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Sithumina Transport – Sri Lanka Lorry Transport & Logistics",
  description:
    "Reliable island-wide goods transport and lorry booking across Sri Lanka.",
  keywords: [
    "Sithumina Transport",
    "Sri Lanka lorry transport",
    "book lorry Sri Lanka",
    "logistics Sri Lanka",
  ],
  authors: [{ name: "Sithumina Transport" }],
  openGraph: {
    title: "Sithumina Transport – Sri Lanka Lorry Transport & Logistics",
    description: "Reliable island-wide goods transport and lorry booking across Sri Lanka.",
    type: "website",
    locale: "si_LK",
  },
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
      className={`${plusJakarta.variable} ${notoSinhala.variable}`}
    >
      <body
        suppressHydrationWarning
        className={`${plusJakarta.variable} ${notoSinhala.variable} antialiased bg-[var(--bg)] text-[var(--ink)] min-h-screen flex flex-col`}
      >
        <LanguageProvider>
          <AuthProvider>
            <AppShell>{children}</AppShell>
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}