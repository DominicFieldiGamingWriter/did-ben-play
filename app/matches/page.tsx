import type { Metadata } from "next";
import MatchesIndex from "../matches-index";
import { staticBenMetadata } from "../../lib/page-metadata";

export const dynamic = "force-dynamic";
export const metadata: Metadata = staticBenMetadata("es-cl", "matches");

export default function SpanishMatchesPage() {
  return <MatchesIndex language="es-cl" />;
}
