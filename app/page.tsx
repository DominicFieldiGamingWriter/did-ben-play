import type { Metadata } from "next";
import BenPlayPage, { getBenShareMetadata } from "./ben-play-page";
import { benOgImage } from "../lib/seo";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const siteUrl =
  process.env.SITE_URL ??
  process.env.NEXT_PUBLIC_SITE_URL ??
  "https://www.didbenplay.com";

export async function generateMetadata(): Promise<Metadata> {
  const social = await getBenShareMetadata("es-cl");
  const pageUrl = new URL("/", siteUrl).toString();
  const image = benOgImage("es-cl");

  return {
    title: { absolute: "¿Jugó Ben Brereton Díaz?" },
    description: social.description,
    alternates: {
      canonical: "/",
      languages: { "es-CL": "/", "en-GB": "/en-uk" }
    },
    openGraph: {
      type: "website",
      siteName: "Did Ben Play",
      url: pageUrl,
      title: social.title,
      description: social.description,
      locale: "es_CL",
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

export default function SpanishHomePage() {
  return <BenPlayPage initialLanguage="es-cl" />;
}
