import type { ReactNode } from "react";
import Link from "next/link";
import { LanguageProvider } from "./language";
import BenSiteHeader from "./ben-site-header";
import SiteFooter from "./site-footer";
import SiteNav from "./site-nav";
import mockup from "./mockup/mockup.module.css";
import styles from "./seo-pages.module.css";
import { jsonLdScript } from "../lib/json-ld";
import { getBenLatestPlayed } from "../lib/ben-player-page";

export default async function InnerPage({
  language,
  jsonLd,
  children
}: {
  language: "es-cl" | "en-uk";
  jsonLd?: unknown[];
  children: ReactNode;
}) {
  const latestPlayed = await getBenLatestPlayed();

  return (
    <LanguageProvider initialLanguage={language}>
      <main className={mockup.root} lang={language === "es-cl" ? "es-CL" : "en-GB"}>
        <div className={mockup.shell}>
          {jsonLd?.map((item, index) => (
            <script
              key={index}
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: jsonLdScript(item) }}
            />
          ))}
          <BenSiteHeader
            language={language}
            latestPlayed={latestPlayed}
            titleAsHomeLink
          />
          <SiteNav language={language} />
          <div className={mockup.pageSections}>
            <section className={mockup.panel}>{children}</section>
            <p className={`${styles.meta} ${styles.backRow}`}>
              <Link href={language === "en-uk" ? "/en-uk" : "/"}>
                {language === "es-cl" ? "Volver al resultado más reciente" : "Back to the latest result"}
              </Link>
            </p>
            <SiteFooter language={language} />
          </div>
        </div>
      </main>
    </LanguageProvider>
  );
}
