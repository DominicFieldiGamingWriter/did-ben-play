import Link from "next/link";
import { LanguageProvider } from "./language";
import BenSiteHeader from "./ben-site-header";
import SiteFooter from "./site-footer";
import SiteNav from "./site-nav";
import mockup from "./mockup/mockup.module.css";
import styles from "./seo-pages.module.css";
import { getBenLatestPlayed } from "../lib/ben-player-page";

export default async function NotFoundPage({
  language
}: {
  language: "es-cl" | "en-uk";
}) {
  const latestPlayed = await getBenLatestPlayed();
  const homeHref = language === "en-uk" ? "/en-uk" : "/";
  const copy =
    language === "es-cl"
      ? {
          title: "No encontramos esta página",
          lead: "Puede que el enlace esté roto o que la página ya no exista.",
          home: "Volver al inicio"
        }
      : {
          title: "We couldn't find this page",
          lead: "The link may be broken, or the page may no longer exist.",
          home: "Back to home"
        };

  return (
    <LanguageProvider initialLanguage={language} notFound>
      <main className={mockup.root} lang={language === "es-cl" ? "es-CL" : "en-GB"}>
        <div className={mockup.shell}>
          <BenSiteHeader
            language={language}
            latestPlayed={latestPlayed}
            titleAsHomeLink
          />
          <SiteNav language={language} />
          <div className={mockup.pageSections}>
            <section className={mockup.panel}>
              <h1 className={styles.pageTitle}>{copy.title}</h1>
              <p className={styles.lead}>{copy.lead}</p>
              <p className={styles.backRow}>
                <Link className={styles.textLink} href={homeHref}>
                  {copy.home}
                </Link>
              </p>
            </section>
            <SiteFooter language={language} />
          </div>
        </div>
      </main>
    </LanguageProvider>
  );
}
