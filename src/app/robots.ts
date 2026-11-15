import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/sign-in"],
      disallow: [
        "/admin",
        "/audit-log",
        "/billing",
        "/customers",
        "/dashboard",
        "/forgot-password",
        "/invoices",
        "/products",
        "/reset-password",
        "/settings",
        "/stock-movements",
        "/team",
      ],
    },
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
