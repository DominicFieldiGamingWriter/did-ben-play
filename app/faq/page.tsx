import type { Metadata } from "next";
import FaqPageView from "../faq-page";
import { staticBenMetadata } from "../../lib/page-metadata";

export const metadata: Metadata = staticBenMetadata("es-cl", "faq");

export default function SpanishFaqPage() {
  return <FaqPageView language="es-cl" />;
}
