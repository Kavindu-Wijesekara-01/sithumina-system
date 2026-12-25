import { privateMetadata } from "@/lib/seo";

export const metadata = privateMetadata("/manage", "Lorry Owners");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
