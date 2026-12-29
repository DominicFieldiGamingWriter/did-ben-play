export const BEN_SITE_URL = "https://www.didbenplay.com";
export const BEN_SITE_NAME = "Did Ben Play";
export const BEN_PLAYER_NAME = "Ben Brereton Díaz";

export function getBenSiteUrl(): string {
  return (
    process.env.SITE_URL ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    BEN_SITE_URL
  ).replace(/\/$/, "");
}

export function absoluteUrl(path: string, siteUrl = getBenSiteUrl()): string {
  return new URL(path, `${siteUrl}/`).toString();
}

export const BEN_OG_IMAGE = {
  url: "/og-ben.jpg",
  width: 1200,
  height: 630,
  alt: "¿Jugó Ben Brereton Díaz?"
};

export const BEN_OG_IMAGE_EN_UK = {
  url: "/og-ben-en-uk.jpg",
  width: 1200,
  height: 630,
  alt: "Did Ben Brereton Díaz play?"
};

export function benOgImage(language: "es-cl" | "en-uk") {
  return language === "en-uk" ? BEN_OG_IMAGE_EN_UK : BEN_OG_IMAGE;
}

export const BEN_ENGLISH_HOME_PATH = "/en-uk";

export function benLanguagePaths(language: "es-cl" | "en-uk") {
  const prefix = language === "en-uk" ? "/en-uk" : "";
  return {
    home: language === "en-uk" ? BEN_ENGLISH_HOME_PATH : "/",
    matches: `${prefix}/matches`,
    stats: `${prefix}/stats`,
    faq: `${prefix}/faq`,
    about: `${prefix}/about`,
    privacy: `${prefix}/privacy`,
    match: (slug: string) => `${prefix}/matches/${slug}`
  };
}

export function equivalentLanguagePath(pathname: string, language: "es-cl" | "en-uk"): string {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const withoutEnglish =
    clean === BEN_ENGLISH_HOME_PATH || clean.startsWith(`${BEN_ENGLISH_HOME_PATH}/`)
      ? clean.slice(BEN_ENGLISH_HOME_PATH.length) || "/"
      : clean;

  if (language === "es-cl") {
    return withoutEnglish;
  }

  return withoutEnglish === "/" ? BEN_ENGLISH_HOME_PATH : `${BEN_ENGLISH_HOME_PATH}${withoutEnglish}`;
}
