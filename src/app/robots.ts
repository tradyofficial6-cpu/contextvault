import type { MetadataRoute } from "next";
import { getAppUrl } from "@/lib/supabase/env";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getAppUrl("https://contextvault-seven.vercel.app");

  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/login", "/signup"],
      disallow: ["/dashboard", "/admin", "/api/", "/embed/", "/auth/"],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
