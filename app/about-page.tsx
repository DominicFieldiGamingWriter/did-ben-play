import InnerPage from "./inner-page";
import styles from "./seo-pages.module.css";
import { getBenTranslation } from "../lib/ben-language";
import { benPersonJsonLd, benWebsiteJsonLd } from "../lib/json-ld";

export default function AboutPage({ language }: { language: "es-cl" | "en-uk" }) {
  const t = (key: string) => getBenTranslation(language, key);
  return (
    <InnerPage language={language} jsonLd={[benPersonJsonLd(), benWebsiteJsonLd()]}>
      <h1 className={styles.pageTitle}>{t("aboutBen")}</h1>
      <div className={styles.prose}>
        <p>{t("bio1")}</p>
        <p>{t("bio2")}</p>
        <p>{t("bio3")}</p>
        <p>{t("bio4")}</p>
        <p>{t("bio5")}</p>
        <p>{t("bio6")}</p>
        <p>
          {language === "es-cl"
            ? "Did Ben Play sigue las apariciones de Ben por el club y por Chile: si jugó, si fue titular, cuántos minutos sumó y si marcó o asistió."
            : "Did Ben Play tracks Ben's club and Chile appearances: whether he played, whether he started, how many minutes he played, and whether he scored or assisted."}
        </p>
      </div>
    </InnerPage>
  );
}
