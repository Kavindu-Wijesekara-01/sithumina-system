import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(
  "/privacy",
  "Privacy Policy | Sithumina Transport",
  "How Sithumina Transport uses and protects your details."
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
