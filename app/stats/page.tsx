import type { Metadata } from "next";
import StatsPage from "../stats-page";
import { staticBenMetadata } from "../../lib/page-metadata";

export const dynamic = "force-dynamic";
export const metadata: Metadata = staticBenMetadata("es-cl", "stats");

export default function SpanishStatsPage() {
  return <StatsPage language="es-cl" />;
}
