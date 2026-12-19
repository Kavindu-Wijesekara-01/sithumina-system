import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { db, collection, getDocs } from "@/lib/fs-server";

export interface PublicBanner {
  id: string;
  title?: string;
  subtitle?: string;
  desktopImage?: string;
  mobileImage?: string;
  viewMode?: "all" | "mobile" | "desktop";
  ctaText?: string;
  isActive: boolean;
  createdAt: number;
}

const getCachedBanners = unstable_cache(
  async (): Promise<PublicBanner[]> => {
    const snap = await getDocs(collection(db, "banners"));
    const items: PublicBanner[] = [];
    snap.docs.forEach((d) => {
      const data = d.data();
      if (data.isActive === false) return;
      items.push({
        id: d.id,
        title: typeof data.title === "string" ? data.title : undefined,
        subtitle: typeof data.subtitle === "string" ? data.subtitle : undefined,
        desktopImage: typeof (data.desktopImage || data.image) === "string" ? (data.desktopImage || data.image) : undefined,
        mobileImage:
          typeof (data.mobileImage || data.desktopImage || data.image) === "string"
            ? (data.mobileImage || data.desktopImage || data.image)
            : undefined,
        viewMode: data.viewMode || "all",
        ctaText: data.ctaText || "Book Now",
        isActive: true,
        createdAt: Number(data.createdAt) || 0,
      });
    });
    items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return items;
  },
  ["public-banners"],
  { revalidate: 600, tags: ["banners"] }
);

export async function GET() {
  try {
    const banners = await getCachedBanners();
    return NextResponse.json(
      { ok: true, banners },
      { headers: { "Cache-Control": "public, max-age=60, s-maxage=600, stale-while-revalidate=1200" } }
    );
  } catch (err) {
    console.warn("Banners API error:", err);
    return NextResponse.json(
      { ok: true, banners: [] },
      { headers: { "Cache-Control": "public, max-age=30, s-maxage=60" } }
    );
  }
}
