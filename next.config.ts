import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The PDF renderer ships its own font and layout engines; keep it out of the server bundle.
  serverExternalPackages: ["@react-pdf/renderer"],
  // The old marketing and pricing pages are gone: the site root is the quiz directory,
  // and prices appear only on the result page after the last question.
  async redirects() {
    return [
      { source: "/pricing", destination: "/", statusCode: 301 },
      { source: "/quizzes", destination: "/", statusCode: 301 },
    ];
  },
  async headers() {
    const noindex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      // Private pages: results and their paywall, comparisons, share links, accounts and APIs.
      ...["/result/:path*", "/compare/:path*", "/s/:path*", "/refund/:path*", "/dashboard", "/reports", "/unsubscribe", "/api/:path*"].map((source) => ({ source, headers: noindex })),
    ];
  },
};

export default nextConfig;
