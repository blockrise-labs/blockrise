import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/network";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/markets", "/launch", "/swap", "/bridge", "/account", "/reserves", "/fees", "/status", "/docs"].map((p) => ({ url: `${SITE_URL}${p}` }));
}
