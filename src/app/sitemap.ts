import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site-url";

/** /sitemap.xml: the two public pages. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: absoluteUrl("/"), changeFrequency: "monthly", priority: 1 },
    { url: absoluteUrl("/privacy"), changeFrequency: "yearly", priority: 0.3 },
  ];
}
