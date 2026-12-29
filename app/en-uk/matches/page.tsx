import type { Metadata } from "next";
import MatchesIndex from "../../matches-index";
import { staticBenMetadata } from "../../../lib/page-metadata";

export const dynamic = "force-dynamic";
export const metadata: Metadata = staticBenMetadata("en-uk", "matches");

export default function EnglishMatchesPage() {
  return <MatchesIndex language="en-uk" />;
}
