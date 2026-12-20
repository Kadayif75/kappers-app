import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  ...(process.env.BARBR_LOCAL_TEST === "1" && { distDir: ".next/local-test" }),
};

export default nextConfig;
