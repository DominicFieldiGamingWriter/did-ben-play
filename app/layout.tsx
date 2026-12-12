import "./globals.css";
import type { Metadata } from "next";
import Script from "next/script";
import { headers } from "next/headers";

const siteUrl =
  process.env.SITE_URL ??
  process.env.NEXT_PUBLIC_SITE_URL ??
  "https://www.didbenplay.com";

const personJsonLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Ben Brereton Díaz",
  jobTitle: "Footballer",
  url: siteUrl
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "¿Jugó Ben Brereton Díaz?",
  description: "¿Jugó Ben Brereton Díaz en su último partido por el club o por la Roja? Mira si Big Ben partió de titular, se quedó en la banca, metió un gol o dio una asistencia la última vez."
};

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
            __html: JSON.stringify(personJsonLd)
          }}
        />
        {children}

        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-4EQ1G5Z9Y7"
          strategy="afterInteractive"
        />

        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){window.dataLayer.push(arguments);}
            gtag("js", new Date());
            gtag("config", "G-4EQ1G5Z9Y7");
          `}
        </Script>
      </body>
    </html>
  );
}