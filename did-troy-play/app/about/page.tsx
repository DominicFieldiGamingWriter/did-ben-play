import type { Metadata } from "next";
import InnerPage from "../inner-page";
import styles from "../seo-pages.module.css";
import { getTroyTranslation } from "../../lib/troy-language";
import { troyPersonJsonLd, troyWebsiteJsonLd } from "../../lib/json-ld";
import { staticTroyMetadata } from "../../lib/page-metadata";

export const metadata: Metadata = staticTroyMetadata("about");

export default function AboutPage() {
  const t = (key: string) => getTroyTranslation("en-uk", key);
  return (
    <InnerPage jsonLd={[troyPersonJsonLd(), troyWebsiteJsonLd()]}>
      <h1 className={styles.pageTitle}>{t("aboutTroy")}</h1>
      <div className={styles.prose}>
        <p>{t("bio1")}</p>
        <p>{t("bio2")}</p>
        <p>{t("bio3")}</p>
        <p>{t("bio4")}</p>
        <p>
          Did Troy Play tracks Troy&apos;s Real Betis and Republic of Ireland appearances: whether he played, whether he started, how many minutes he played, and whether he scored or assisted.
        </p>
      </div>
    </InnerPage>
  );
}
