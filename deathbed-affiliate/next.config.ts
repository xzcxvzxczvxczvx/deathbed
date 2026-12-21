import type { NextConfig } from "next";

const KEY = "/r/deathbed-affiliate";

const nextConfig: NextConfig = {
  basePath: KEY,
  assetPrefix: KEY,
  env: { MOCK_DB: "1" },
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  images: { unoptimized: true },
  experimental: { cpus: 1 },
};

export default nextConfig;
