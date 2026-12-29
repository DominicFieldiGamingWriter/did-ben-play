import type { Metadata } from "next";
import { TROY_OG_IMAGE, TROY_OG_IMAGE_SERIOUS, TROY_SITE_NAME, absoluteUrl, getTroySiteUrl } from "./seo";

export function troyPageMetadata({
  title,
  description,
  path,
  played
}: {
  title: string;
  description: string;
  path: string;
  played?: boolean;
}): Metadata {
  const siteUrl = getTroySiteUrl();
  const image = played === false ? TROY_OG_IMAGE_SERIOUS : TROY_OG_IMAGE;
  return {
    metadataBase: new URL(siteUrl),
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: TROY_SITE_NAME,
      url: absoluteUrl(path, siteUrl),
      title,
      description,
      locale: "en_IE",
      images: [image]
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image.url]
    }
  };
}

export function staticTroyMetadata(page: "matches" | "stats" | "faq" | "about" | "privacy"): Metadata {
  const copy = {
    matches: {
      title: "Troy Parrott matches | Did Troy play?",
      description:
        "Troy Parrott match history: opponent, date, appearance, minutes, goals, assists and cards for Real Betis and Ireland.",
      path: "/matches"
    },
    stats: {
      title: "Troy Parrott stats | Minutes, goals and assists",
      description:
        "Troy Parrott season stats: matches, starts, minutes played, goals and assists for club and country.",
      path: "/stats"
    },
    faq: {
      title: "FAQ | Did Troy Parrott play?",
      description: "Answers about whether Troy Parrott played, his minutes, goals and Ireland appearances.",
      path: "/faq"
    },
    about: {
      title: "About Troy Parrott | Did Troy Play",
      description: "Biography of Troy Parrott and how Did Troy Play tracks his Real Betis and Ireland matches.",
      path: "/about"
    },
    privacy: {
      title: "Privacy | Did Troy Play",
      description: "How Did Troy Play handles visits, analytics and third-party links.",
      path: "/privacy"
    }
  } as const;
  return troyPageMetadata(copy[page]);
}
