import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(
  "/register-vehicle",
  "Register Your Lorry | Join Sithumina Transport",
  "Own a lorry in Sri Lanka? Register it with Sithumina Transport and get transport work."
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
