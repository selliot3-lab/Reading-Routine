import type { MetadataRoute } from "next";
import { STAGING } from "@/lib/siteMode";

export default function robots(): MetadataRoute.Robots {
  return STAGING ? { rules: { userAgent: "*", disallow: "/" } } : { rules: { userAgent: "*", allow: "/" } };
}
