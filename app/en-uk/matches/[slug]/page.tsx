import type { Metadata } from "next";
import MatchDetail from "../../../match-detail";
import { getBenMatch } from "../../../../lib/match-catalog";
import { buildMatchSummary, isIndexableMatch } from "../../../../lib/match-record";
import { benPageMetadata } from "../../../../lib/page-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const match = await getBenMatch(slug);
  if (!isIndexableMatch(match)) {
    return { title: "Match not found | Did Ben Play", robots: { index: false, follow: false } };
  }
  const summary = buildMatchSummary(match, "Ben Brereton Díaz", "en");
  return benPageMetadata({
    language: "en-uk",
    title: `Did Ben play? ${match.played ? "Yes" : "No"} – ${match.home} vs ${match.away}`,
    description: summary,
    path: `/en-uk/matches/${match.slug}`,
    played: match.played
  });
}

export default async function EnglishMatchPage({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <MatchDetail language="en-uk" slug={slug} />;
}
