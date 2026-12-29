import "./globals.css";
import type { Metadata } from "next";
import Script from "next/script";
import { headers } from "next/headers";
import { BEN_SITE_NAME, benOgImage, getBenSiteUrl } from "../lib/seo";
import { benPersonJsonLd, benWebsiteJsonLd, jsonLdScript } from "../lib/json-ld";

const siteUrl = getBenSiteUrl();
const gaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "G-4EQ1G5Z9Y7";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const language = requestHeaders.get("x-ben-language") === "en-GB" ? "en-uk" : "es-cl";
  const image = benOgImage(language);

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: "¿Jugó Ben Brereton Díaz? Minutos, goles y estadísticas",
      template: "%s"
    },
    description:
      "¿Jugó Ben Brereton Díaz? Revisa si Big Ben fue titular, cuántos minutos jugó, si marcó o asistió por Sheffield United o por la Roja.",
    applicationName: BEN_SITE_NAME,
    openGraph: {
      type: "website",
      siteName: BEN_SITE_NAME,
      locale: language === "en-uk" ? "en_GB" : "es_CL",
      images: [image]
    },
    twitter: {
      card: "summary_large_image",
      images: [image.url]
    }
  };
}

export default async function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  const requestHeaders = await headers();
  const language = requestHeaders.get("x-ben-language") === "en-GB" ? "en-GB" : "es-CL";
  return (
    <html lang={language}>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLdScript([benPersonJsonLd(), benWebsiteJsonLd()])
          }}
        />
        {children}

        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
          strategy="afterInteractive"
        />

        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){window.dataLayer.push(arguments);}
            gtag("js", new Date());
            gtag("config", "${gaId}");
          `}
        </Script>
      </body>
    </html>
  );
}
