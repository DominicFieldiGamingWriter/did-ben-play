import type { Metadata } from "next";
import AboutPageView from "../about-page";
import { staticBenMetadata } from "../../lib/page-metadata";

export const metadata: Metadata = staticBenMetadata("es-cl", "about");

export default function SpanishAboutPage() {
  return <AboutPageView language="es-cl" />;
}
