import type { Metadata } from "next";
import TroyPlayPage, { getTroyShareMetadata } from "./troy-play-page";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const siteUrl = process.env.SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? "https://didtroyplay.com";

export async function generateMetadata(): Promise<Metadata> {
  const social = await getTroyShareMetadata();
  return {
    title: social.title,
    description: social.description,
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      siteName: "Did Troy Play",
      url: siteUrl,
      title: social.title,
      description: social.description,
      locale: "en_IE",
      images: [{
        url: social.image.includes("serious") ? "/og-troy-serious.jpg" : "/og-troy.jpg",
        width: 1200,
        height: 630,
        alt: "Troy Parrott"
      }]
    },
    twitter: {
      card: "summary_large_image",
      title: social.title,
      description: social.description,
      images: [social.image.includes("serious") ? "/og-troy-serious.jpg" : "/og-troy.jpg"]
    }
  };
}

export default function HomePage() {
  return <TroyPlayPage initialLanguage="en-uk" />;
}
