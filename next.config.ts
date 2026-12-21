import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Permit a second staged build beside a live standalone server on Windows.
  distDir: process.env.SVG_BAKERY_NEXT_DIST_DIR || '.next',
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
