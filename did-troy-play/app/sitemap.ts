import type { MetadataRoute } from "next";
import { getTroyMatches } from "../lib/match-catalog";
import { getTroySiteUrl } from "../lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getTroySiteUrl();
  const matches = await getTroyMatches();
  const pages = ["/", "/matches", "/stats", "/faq", "/about", "/privacy"].map((path) => ({
    url: `${siteUrl}${path === "/" ? "/" : path}`
  }));
  const matchPages = matches.map((match) => ({
    url: `${siteUrl}/matches/${match.slug}`
  }));
  return [...pages, ...matchPages];
}
