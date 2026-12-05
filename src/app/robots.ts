import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    // Results (where the paywall lives), comparisons, share links and accounts stay out of search.
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/result/", "/compare/", "/dashboard", "/admin", "/dev/", "/refund/", "/s/", "/reports", "/unsubscribe"] }],
    sitemap: `${appUrl()}/sitemap.xml`,
  };
}
