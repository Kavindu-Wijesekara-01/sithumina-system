import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(
  "/book-vehicle",
  "Book a Lorry or Bus Online | Sithumina Transport Sri Lanka",
  "Choose a Dimo Batta, Maximo, freezer, 20 ft lorry or a 28-seat A/C bus and send your booking online. Know the price before you pay."
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
