export const TROY_SITE_URL = "https://didtroyplay.com";
export const TROY_SITE_NAME = "Did Troy Play";
export const TROY_PLAYER_NAME = "Troy Parrott";

export function getTroySiteUrl(): string {
  return (
    process.env.SITE_URL ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    TROY_SITE_URL
  ).replace(/\/$/, "");
}

export function absoluteUrl(path: string, siteUrl = getTroySiteUrl()): string {
  return new URL(path, `${siteUrl}/`).toString();
}

export const TROY_OG_IMAGE = {
  url: "/og-troy.jpg",
  width: 1200,
  height: 630,
  alt: "Did Troy Parrott play?"
};

export const TROY_OG_IMAGE_SERIOUS = {
  url: "/og-troy-serious.jpg",
  width: 1200,
  height: 630,
  alt: "Did Troy Parrott play?"
};
