import type { Metadata } from "next";
import MatchDetail from "../../match-detail";
import { getBenMatch } from "../../../lib/match-catalog";
import { displayMatchNames } from "../../../lib/match-display";
import { buildMatchSummary, isIndexableMatch } from "../../../lib/match-record";
import { benPageMetadata } from "../../../lib/page-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const match = await getBenMatch(slug);
  if (!isIndexableMatch(match)) {
    return { title: "Partido no encontrado | Did Ben Play", robots: { index: false, follow: false } };
  }
  const display = displayMatchNames(match, "es-cl");
  const summary = buildMatchSummary(display, "Ben Brereton Díaz", "es");
  return benPageMetadata({
    language: "es-cl",
    title: `¿Jugó Ben? ${match.played ? "Sí" : "No"} – ${display.home} vs ${display.away}`,
    description: summary,
    path: `/matches/${match.slug}`
  });
}

export default async function SpanishMatchPage({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <MatchDetail language="es-cl" slug={slug} />;
}
