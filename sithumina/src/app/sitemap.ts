import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site-config";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/about", "/book-vehicle", "/contact", "/faq", "/reviews", "/privacy", "/terms"].map((path) => ({
    url: `${siteConfig.siteUrl}${path}`,
  }));
}
