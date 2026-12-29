import type { Metadata } from "next";
import StatsPage from "../../stats-page";
import { staticBenMetadata } from "../../../lib/page-metadata";

export const dynamic = "force-dynamic";
export const metadata: Metadata = staticBenMetadata("en-uk", "stats");

export default function EnglishStatsPage() {
  return <StatsPage language="en-uk" />;
}
