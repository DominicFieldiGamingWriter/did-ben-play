import type { Metadata } from "next";
import BenPlayPage, { getBenShareMetadata } from "./ben-play-page";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const siteUrl =
  process.env.SITE_URL ??
  process.env.NEXT_PUBLIC_SITE_URL ??
  "https://www.didbenplay.com";

export async function generateMetadata(): Promise<Metadata> {
  const social = await getBenShareMetadata("es-cl");
  const pageUrl = new URL("/", siteUrl).toString();

  return {
    title: { absolute: "¿Jugó Ben Brereton Díaz?" },
    description: social.description,
    alternates: {
      canonical: "/",
      languages: { "es-CL": "/", "en-GB": "/en-uk/" }
    },
    openGraph: {
      type: "website",
      siteName: "Did Ben Play",
      url: pageUrl,
      title: social.title,
      description: social.description,
      locale: "es_CL",
      images: [{
        url: social.image.includes("serious") ? "/og-ben-serious.jpg" : "/og-ben.jpg",
        width: 1200,
        height: 630,
        alt: "Ben Brereton Díaz"
      }]
    },
    twitter: {
      card: "summary_large_image",
      title: social.title,
      description: social.description,
      images: [social.image.includes("serious") ? "/og-ben-serious.jpg" : "/og-ben.jpg"]
    }
  };
}

export default function SpanishHomePage() {
  return <BenPlayPage initialLanguage="es-cl" />;
}
