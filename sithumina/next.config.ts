import type { NextConfig } from "next";

// The Admin desktop app ships a self-contained server (see ../sithumina-desktop)
const desktop = process.env.SITHUMINA_DESKTOP === "1";

const nextConfig: NextConfig = {
  devIndicators: false,
  ...(desktop ? { output: "standalone" as const, outputFileTracingRoot: process.cwd() } : {}),
  experimental: {
    // Vehicle photos are sent with the form
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
