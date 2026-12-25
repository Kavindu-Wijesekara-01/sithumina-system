import { privateMetadata } from "@/lib/seo";

export const metadata = privateMetadata("/login", "My Account");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
