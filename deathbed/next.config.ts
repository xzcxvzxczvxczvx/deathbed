import type { NextConfig } from "next";

const KEY = "/r/deathbed";

const nextConfig: NextConfig = {
  // Sandbox replica: skip type/lint gates and allow remote product art.
  basePath: KEY,
  assetPrefix: KEY,
  env: { MOCK_DB: "1" },
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  images: { unoptimized: true },
  experimental: {
    viewTransition: true,
    cpus: 1,
  },
  async rewrites() {
    return [
      { source: "/products", destination: "/" },
      { source: "/terms-of-service", destination: "/" },
      { source: "/privacy-policy", destination: "/" },
      { source: "/refund-policy", destination: "/" },
    ];
  },
};

export default nextConfig;
