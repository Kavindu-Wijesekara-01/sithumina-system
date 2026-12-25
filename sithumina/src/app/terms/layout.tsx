import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(
  "/terms",
  "Terms of Service | Sithumina Transport",
  "The terms for booking a vehicle with Sithumina Transport."
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
