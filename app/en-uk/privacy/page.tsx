import type { Metadata } from "next";
import PrivacyPageView from "../../privacy-page";
import { staticBenMetadata } from "../../../lib/page-metadata";

export const metadata: Metadata = staticBenMetadata("en-uk", "privacy");

export default function EnglishPrivacyPage() {
  return <PrivacyPageView language="en-uk" />;
}
