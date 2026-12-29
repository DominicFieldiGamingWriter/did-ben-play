import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import { TROY_OG_IMAGE, TROY_SITE_NAME, getTroySiteUrl } from "../lib/seo";
import { jsonLdScript, troyPersonJsonLd, troyWebsiteJsonLd } from "../lib/json-ld";

const siteUrl = getTroySiteUrl();
const gaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Did Troy Parrott play? Minutes, goals and Ireland stats",
    template: "%s"
  },
  description:
    "Did Troy Parrott play? Check whether he started, how many minutes he played, and whether he scored or assisted for Real Betis or the Republic of Ireland.",
  applicationName: TROY_SITE_NAME,
  openGraph: {
    type: "website",
    siteName: TROY_SITE_NAME,
    title: "Did Troy Parrott play?",
    description: "Troy Parrott's latest match, appearance, minutes, goals, assists and upcoming fixtures.",
    url: siteUrl,
    locale: "en_IE",
    images: [TROY_OG_IMAGE]
  },
  twitter: {
    card: "summary_large_image",
    title: "Did Troy Parrott play?",
    images: [TROY_OG_IMAGE.url]
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IE">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLdScript([troyPersonJsonLd(), troyWebsiteJsonLd()])
          }}
        />
        {children}
        {gaId ? (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
            <Script id="google-analytics" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){window.dataLayer.push(arguments);}
                gtag("js", new Date());
                gtag("config", "${gaId}");
              `}
            </Script>
          </>
        ) : null}
      </body>
    </html>
  );
}
