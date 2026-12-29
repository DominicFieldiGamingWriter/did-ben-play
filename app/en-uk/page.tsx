import type { Metadata } from "next";
import BenPlayPage, { getBenShareMetadata } from "../ben-play-page";
import { benOgImage } from "../../lib/seo";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const siteUrl =
  process.env.SITE_URL ??
  process.env.NEXT_PUBLIC_SITE_URL ??
  "https://www.didbenplay.com";

export async function generateMetadata(): Promise<Metadata> {
  const social = await getBenShareMetadata("en-uk");
  const pageUrl = new URL("/en-uk", siteUrl).toString();
  const image = benOgImage("en-uk");

  return {
    title: { absolute: "Did Ben Brereton Díaz play?" },
    description: social.description,
    alternates: {
      canonical: "/en-uk",
      languages: { "es-CL": "/", "en-GB": "/en-uk" }
    },
    openGraph: {
      type: "website",
      siteName: "Did Ben Play",
      url: pageUrl,
      title: social.title,
      description: social.description,
      locale: "en_GB",
      images: [image]
    },
    twitter: {
      card: "summary_large_image",
      title: social.title,
      description: social.description,
      images: [image.url]
    }
  };
}

export default function EnglishHomePage() {
  return <BenPlayPage initialLanguage="en-uk" />;
}
