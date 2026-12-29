import type { MetadataRoute } from "next";
import { getBenMatches } from "../lib/match-catalog";
import { getBenSiteUrl } from "../lib/seo";

export const dynamic = "force-dynamic";

function languageEntry(siteUrl: string, spanishPath: string, englishPath: string) {
  const spanishUrl = `${siteUrl}${spanishPath}`;
  const englishUrl = `${siteUrl}${englishPath}`;
  const languages = { "es-CL": spanishUrl, "en-GB": englishUrl };
  return [
    { url: spanishUrl, alternates: { languages } },
    { url: englishUrl, alternates: { languages } }
  ];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getBenSiteUrl();
  const matches = await getBenMatches();
  const staticPages = [
    ...languageEntry(siteUrl, "/", "/en-uk/"),
    ...languageEntry(siteUrl, "/matches", "/en-uk/matches"),
    ...languageEntry(siteUrl, "/stats", "/en-uk/stats"),
    ...languageEntry(siteUrl, "/faq", "/en-uk/faq"),
    ...languageEntry(siteUrl, "/about", "/en-uk/about"),
    ...languageEntry(siteUrl, "/privacy", "/en-uk/privacy")
  ];
  const matchPages = matches.flatMap((match) =>
    languageEntry(siteUrl, `/matches/${match.slug}`, `/en-uk/matches/${match.slug}`)
  );
  return [...staticPages, ...matchPages];
}
