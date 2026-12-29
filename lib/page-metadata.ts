import type { Metadata } from "next";
import { BEN_OG_IMAGE, BEN_OG_IMAGE_SERIOUS, BEN_SITE_NAME, absoluteUrl, benLanguagePaths, getBenSiteUrl } from "./seo";

export function benPageMetadata({
  language,
  title,
  description,
  path,
  played
}: {
  language: "es-cl" | "en-uk";
  title: string;
  description: string;
  path: string;
  played?: boolean;
}): Metadata {
  const siteUrl = getBenSiteUrl();
  const paths = benLanguagePaths(language);
  const spanishPath = path.replace(/^\/en-uk/, "") || "/";
  const englishPath = spanishPath === "/" ? "/en-uk/" : `/en-uk${spanishPath}`;
  const image = played === false ? BEN_OG_IMAGE_SERIOUS : BEN_OG_IMAGE;
  const canonical = language === "en-uk" ? englishPath : spanishPath === "/" ? "/" : spanishPath;

  return {
    metadataBase: new URL(siteUrl),
    title,
    description,
    alternates: {
      canonical,
      languages: {
        "es-CL": spanishPath === "/" ? "/" : spanishPath,
        "en-GB": englishPath
      }
    },
    openGraph: {
      type: "website",
      siteName: BEN_SITE_NAME,
      url: absoluteUrl(canonical, siteUrl),
      title,
      description,
      locale: language === "es-cl" ? "es_CL" : "en_GB",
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

export function staticBenMetadata(
  language: "es-cl" | "en-uk",
  page: "matches" | "stats" | "faq" | "about" | "privacy"
): Metadata {
  const paths = benLanguagePaths(language);
  const copy = {
    matches: {
      es: {
        title: "Partidos de Ben Brereton Díaz | ¿Jugó Ben?",
        description:
          "Historial de partidos de Ben Brereton Díaz: rival, fecha, si jugó, minutos, goles, asistencias y tarjetas por el club y por Chile."
      },
      en: {
        title: "Ben Brereton Díaz matches | Did Ben play?",
        description:
          "Ben Brereton Díaz match history: opponent, date, appearance, minutes, goals, assists and cards for club and Chile."
      }
    },
    stats: {
      es: {
        title: "Estadísticas de Ben Brereton Díaz | Minutos y goles",
        description:
          "Estadísticas de temporada de Ben Brereton Díaz: partidos, titularidades, minutos, goles y asistencias."
      },
      en: {
        title: "Ben Brereton Díaz stats | Minutes, goals and assists",
        description:
          "Ben Brereton Díaz season stats: matches, starts, minutes played, goals and assists for club and country."
      }
    },
    faq: {
      es: {
        title: "Preguntas frecuentes | ¿Jugó Ben?",
        description:
          "Preguntas frecuentes sobre si jugó Ben Brereton Díaz, sus minutos, goles y partidos de Chile."
      },
      en: {
        title: "FAQ | Did Ben Brereton Díaz play?",
        description:
          "Answers about whether Ben Brereton Díaz played, his minutes, goals and Chile appearances."
      }
    },
    about: {
      es: {
        title: "Sobre Ben Brereton Díaz | Did Ben Play",
        description:
          "Biografía de Ben Brereton Díaz y cómo Did Ben Play sigue sus partidos por Sheffield United y la Roja."
      },
      en: {
        title: "About Ben Brereton Díaz | Did Ben Play",
        description:
          "Biography of Ben Brereton Díaz and how Did Ben Play tracks his Sheffield United and Chile matches."
      }
    },
    privacy: {
      es: {
        title: "Privacidad | Did Ben Play",
        description: "Cómo Did Ben Play trata las visitas, las estadísticas y los enlaces a sitios de terceros."
      },
      en: {
        title: "Privacy | Did Ben Play",
        description: "How Did Ben Play handles visits, analytics and third-party links."
      }
    }
  } as const;

  const text = language === "es-cl" ? copy[page].es : copy[page].en;
  return benPageMetadata({
    language,
    title: text.title,
    description: text.description,
    path: paths[page]
  });
}
