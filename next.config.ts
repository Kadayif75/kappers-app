import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    const securityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      {
        key: "Content-Security-Policy",
        value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'",
      },
    ];
    if (process.env.NODE_ENV === "production") {
      securityHeaders.push({
        key: "Content-Security-Policy-Report-Only",
        value: "script-src 'self' https://va.vercel-scripts.com; script-src-attr 'none'",
      });
    }
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/admin/platform/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/((?!embed/[^/]+$).*)", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
      {
        source: "/embed/:slug",
        headers: [{
          key: "Content-Security-Policy",
          value: "base-uri 'self'; object-src 'none'; frame-ancestors https:" +
            (process.env.NODE_ENV === "development" ? " http:" : "") + "; form-action 'self'",
        }],
      },
    ];
  },
  ...(process.env.BARBR_LOCAL_TEST === "1" && { distDir: ".next/local-test" }),
};

export default nextConfig;
