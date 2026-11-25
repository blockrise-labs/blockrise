import type { MetadataRoute } from "next";
import { IS_TESTNET, SITE_URL } from "@/lib/network";

export default function robots(): MetadataRoute.Robots {
  return { rules: IS_TESTNET ? { userAgent: "*", disallow: "/api/" } : { userAgent: "*", allow: "/", disallow: "/api/" }, sitemap: `${SITE_URL}/sitemap.xml` };
}
