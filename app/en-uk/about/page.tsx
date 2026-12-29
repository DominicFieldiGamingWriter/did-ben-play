import type { Metadata } from "next";
import AboutPageView from "../../about-page";
import { staticBenMetadata } from "../../../lib/page-metadata";

export const metadata: Metadata = staticBenMetadata("en-uk", "about");

export default function EnglishAboutPage() {
  return <AboutPageView language="en-uk" />;
}
