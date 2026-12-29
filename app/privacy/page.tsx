import type { Metadata } from "next";
import PrivacyPageView from "../privacy-page";
import { staticBenMetadata } from "../../lib/page-metadata";

export const metadata: Metadata = staticBenMetadata("es-cl", "privacy");

export default function SpanishPrivacyPage() {
  return <PrivacyPageView language="es-cl" />;
}
