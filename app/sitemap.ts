import type { MetadataRoute } from "next";
import { getBenMatches, getBenSnapshot } from "../lib/match-catalog";
import { BEN_ENGLISH_HOME_PATH, getBenSiteUrl } from "../lib/seo";
import { hubLastModified, matchLastModified, snapshotUpdatedAt } from "../lib/sitemap-dates";

export const dynamic = "force-dynamic";

function languageEntry(
  siteUrl: string,
  spanishPath: string,
  englishPath: string,
  lastModified?: Date | null
) {
  const spanishUrl = `${siteUrl}${spanishPath}`;
  const englishUrl = `${siteUrl}${englishPath}`;
  const languages = { "es-CL": spanishUrl, "en-GB": englishUrl };
  const lastmod = lastModified ?? undefined;
  return [
    { url: spanishUrl, lastModified: lastmod, alternates: { languages } },
    { url: englishUrl, lastModified: lastmod, alternates: { languages } }
  ];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getBenSiteUrl();
  const [snapshot, matches] = await Promise.all([getBenSnapshot(), getBenMatches()]);
  const updatedAt = snapshotUpdatedAt(snapshot);
  const latestMatch = matches[0] ?? null;
  const staticPages = [
    ...languageEntry(siteUrl, "/", BEN_ENGLISH_HOME_PATH, hubLastModified("home", { latestMatch, snapshotUpdatedAt: updatedAt })),
    ...languageEntry(siteUrl, "/matches", "/en-uk/matches", hubLastModified("matches", { latestMatch, snapshotUpdatedAt: updatedAt })),
    ...languageEntry(siteUrl, "/stats", "/en-uk/stats", hubLastModified("stats", { latestMatch, snapshotUpdatedAt: updatedAt })),
    ...languageEntry(siteUrl, "/faq", "/en-uk/faq", hubLastModified("faq")),
    ...languageEntry(siteUrl, "/about", "/en-uk/about", hubLastModified("about")),
    ...languageEntry(siteUrl, "/privacy", "/en-uk/privacy", hubLastModified("privacy"))
  ];
  const matchPages = matches.flatMap((match, index) =>
    languageEntry(
      siteUrl,
      `/matches/${match.slug}`,
      `/en-uk/matches/${match.slug}`,
      matchLastModified(match, { snapshotUpdatedAt: updatedAt, isLatest: index === 0 })
    )
  );
  return [...staticPages, ...matchPages];
}
