import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(
  "/reviews",
  "Customer Reviews | Sithumina Transport Sri Lanka",
  "What customers say about moving house, sending goods and hiring lorries with Sithumina Transport."
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
