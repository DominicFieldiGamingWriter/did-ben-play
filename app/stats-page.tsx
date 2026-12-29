import Link from "next/link";
import InnerPage from "./inner-page";
import styles from "./seo-pages.module.css";
import { getBenSeasonStats } from "../lib/match-catalog";
import { benLanguagePaths } from "../lib/seo";
import { seasonStartIso } from "../lib/match-record";
import { benPersonJsonLd } from "../lib/json-ld";

export default async function StatsPage({ language }: { language: "es-cl" | "en-uk" }) {
  const { matches, stats } = await getBenSeasonStats();
  const paths = benLanguagePaths(language);
  const seasonStart = seasonStartIso().slice(0, 10);

  return (
    <InnerPage language={language} jsonLd={[benPersonJsonLd()]}>
      <h1 className={styles.pageTitle}>
        {language === "es-cl"
          ? "Estadísticas de temporada de Ben Brereton Díaz"
          : "Ben Brereton Díaz season stats"}
      </h1>
      <p className={styles.lead}>
        {language === "es-cl"
          ? `Minutos, goles, asistencias y partidos de Ben desde el ${seasonStart}, según los partidos con datos confirmados.`
          : `Ben's minutes, goals, assists and appearances since ${seasonStart}, using matches with confirmed data.`}
      </p>
      <div className={styles.statsGrid}>
        <div className={styles.stat}><strong>{stats.matches}</strong><span>{language === "es-cl" ? "Partidos" : "Matches"}</span></div>
        <div className={styles.stat}><strong>{stats.played}</strong><span>{language === "es-cl" ? "Jugó" : "Played"}</span></div>
        <div className={styles.stat}><strong>{stats.started}</strong><span>{language === "es-cl" ? "Titular" : "Starts"}</span></div>
        <div className={styles.stat}><strong>{stats.minutes}</strong><span>{language === "es-cl" ? "Minutos" : "Minutes"}</span></div>
        <div className={styles.stat}><strong>{stats.goals}</strong><span>{language === "es-cl" ? "Goles" : "Goals"}</span></div>
        <div className={styles.stat}><strong>{stats.assists}</strong><span>{language === "es-cl" ? "Asistencias" : "Assists"}</span></div>
      </div>
      <p className={styles.lead} style={{ marginTop: 22 }}>
        <Link className={styles.textLink} href={paths.matches}>
          {language === "es-cl"
            ? `Ver los ${matches.length} partidos de esta temporada`
            : `See the ${matches.length} matches from this season`}
        </Link>
      </p>
    </InnerPage>
  );
}
