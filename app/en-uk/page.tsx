import type { Metadata } from "next";
import BenPlayPage from "../ben-play-page";
export const dynamic = "force-dynamic";
export const revalidate = 0;
const title = "Did Ben Brereton Díaz Play?";
const description = "Did Ben Brereton Díaz play in his last match for club or country? Find out whether Big Ben started, was on the bench, scored or assisted in his latest game.";
export const metadata: Metadata = {
  title, description,
  alternates: { canonical: "/en-uk/", languages: { "es-CL": "/", "en-GB": "/en-uk/", "x-default": "/" } },
  openGraph: { title, description, locale: "en_GB", type: "website" },
  twitter: { card: "summary_large_image", title, description }
};
export default function EnglishHomePage() {
  return <BenPlayPage initialLanguage="en-uk" />;
}
