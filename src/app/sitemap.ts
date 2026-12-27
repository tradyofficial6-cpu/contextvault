import type { MetadataRoute } from "next";
import { getAppUrl } from "@/lib/supabase/env";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getAppUrl("https://contextvault-seven.vercel.app");
  const now = new Date();

  return [
    {
      url: `${baseUrl}/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${baseUrl}/signup`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/login`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];
}
