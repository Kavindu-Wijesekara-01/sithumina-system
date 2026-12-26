import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(
  "/faq",
  "Lorry Hire Questions and Answers | Sithumina Transport",
  "How to book a lorry, see your bookings and save with a return load with Sithumina Transport."
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
