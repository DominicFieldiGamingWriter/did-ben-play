import Link from "next/link";
import { benLanguagePaths } from "../lib/seo";
import { benSiteNavLabels } from "../lib/site-nav-labels";
import styles from "./seo-pages.module.css";

export default function SiteNav({ language }: { language: "es-cl" | "en-uk" }) {
  const paths = benLanguagePaths(language);
  const labels = benSiteNavLabels(language);

  return (
    <nav className={styles.nav} aria-label={language === "es-cl" ? "Secciones del sitio" : "Site sections"}>
      <Link href={paths.home}>{labels.home}</Link>
      <Link href={paths.matches}>{labels.matches}</Link>
      <Link href={paths.stats}>{labels.stats}</Link>
      <Link href={paths.faq}>{labels.faq}</Link>
      <Link href={paths.about}>{labels.about}</Link>
      <Link href={paths.privacy}>{labels.privacy}</Link>
    </nav>
  );
}
