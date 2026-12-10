import { sitemapResponse } from "@/lib/site/seo-files";

export const dynamic = "force-dynamic";

export function GET() {
  return sitemapResponse();
}
