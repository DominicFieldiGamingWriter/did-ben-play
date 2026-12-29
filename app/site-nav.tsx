import Link from "next/link";
import { benLanguagePaths } from "../lib/seo";
import styles from "./seo-pages.module.css";

export default function SiteNav({ language }: { language: "es-cl" | "en-uk" }) {
  const paths = benLanguagePaths(language);
  const labels =
    language === "es-cl"
      ? {
          home: "Inicio",
          matches: "Partidos",
          stats: "Estadísticas",
          faq: "Preguntas",
          about: "Sobre Ben",
          privacy: "Privacidad"
        }
      : {
          home: "Home",
          matches: "Matches",
          stats: "Season stats",
          faq: "FAQ",
          about: "About Ben",
          privacy: "Privacy"
        };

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
