import type { Metadata } from "next";
import FaqPageView from "../../faq-page";
import { staticBenMetadata } from "../../../lib/page-metadata";

export const metadata: Metadata = staticBenMetadata("en-uk", "faq");

export default function EnglishFaqPage() {
  return <FaqPageView language="en-uk" />;
}
