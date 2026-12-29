import type { Metadata } from "next";
import "./globals.css";

const siteUrl = process.env.SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? "https://didtroyplay.com";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Did Troy Play?",
  description: "Did Troy Parrott start, play, score or assist for Real Betis or the Republic of Ireland? Check his latest match and next fixture.",
  openGraph: {
    type: "website",
    siteName: "Did Troy Play?",
    title: "Did Troy Play?",
    description: "Troy Parrott's latest match, appearance, goals, assists and upcoming fixtures.",
    url: siteUrl
  },
  twitter: { card: "summary_large_image", title: "Did Troy Play?" }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-IE"><body>{children}</body></html>;
}