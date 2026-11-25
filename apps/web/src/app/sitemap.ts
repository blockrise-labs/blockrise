import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/network";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/markets", "/launch", "/reserves", "/bridge", "/docs"].map((p) => ({ url: `${SITE_URL}${p}` }));
}
