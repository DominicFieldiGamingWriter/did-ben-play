import type { MetadataRoute } from "next";

const SITE_URL = (
  process.env.SITE_URL ??
  process.env.NEXT_PUBLIC_SITE_URL ??
  "https://www.didbenplay.com"
).replace(/\/$/, "");

export default function sitemap(): MetadataRoute.Sitemap {
  const spanishUrl = `${SITE_URL}/`;
  const englishUrl = `${SITE_URL}/en-uk/`;
  const languages = {
    "es-CL": spanishUrl,
    "en-GB": englishUrl
  };

  return [
    {
      url: spanishUrl,
      alternates: { languages }
    },
    {
      url: englishUrl,
      alternates: { languages }
    }
  ];
}
