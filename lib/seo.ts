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
  alt: "Did Ben Brereton Díaz play?"
};

export const BEN_OG_IMAGE_SERIOUS = {
  url: "/og-ben-serious.jpg",
  width: 1200,
  height: 630,
  alt: "Did Ben Brereton Díaz play?"
};

export function benLanguagePaths(language: "es-cl" | "en-uk") {
  const prefix = language === "en-uk" ? "/en-uk" : "";
  return {
    home: language === "en-uk" ? "/en-uk/" : "/",
    matches: `${prefix}/matches`,
    stats: `${prefix}/stats`,
    faq: `${prefix}/faq`,
    about: `${prefix}/about`,
    privacy: `${prefix}/privacy`,
    match: (slug: string) => `${prefix}/matches/${slug}`
  };
}
