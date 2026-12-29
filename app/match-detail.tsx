import { notFound } from "next/navigation";
import InnerPage from "./inner-page";
import styles from "./seo-pages.module.css";
import { getBenMatch } from "../lib/match-catalog";
import {
  buildMatchSummary,
  formatMatchDate,
  isIndexableMatch,
  scoreLabel
} from "../lib/match-record";
import { benPersonJsonLd, benSportsEventJsonLd, matchPageUrl } from "../lib/json-ld";

export default async function MatchDetail({
  language,
  slug
}: {
  language: "es-cl" | "en-uk";
  slug: string;
}) {
  const match = await getBenMatch(slug);
  if (!isIndexableMatch(match)) notFound();

  const locale = language === "es-cl" ? "es-CL" : "en-GB";
  const timeZone = language === "es-cl" ? "America/Santiago" : "Europe/London";
  const summary = buildMatchSummary(match, "Ben Brereton Díaz", language === "es-cl" ? "es" : "en");
  const pageUrl = matchPageUrl(match.slug, language);

  return (
    <InnerPage
      language={language}
      jsonLd={[benPersonJsonLd(), benSportsEventJsonLd(match, pageUrl)]}
    >
      <p className={styles.meta}>
        {formatMatchDate(match.kickoff, locale, timeZone)}
        {match.competition ? ` · ${match.competition}` : ""}
      </p>
      <h1 className={styles.pageTitle}>
        {language === "es-cl" ? "¿Jugó Ben? " : "Did Ben play? "}
        {match.home} {scoreLabel(match) || "vs"} {match.away}
      </h1>
      <p className={styles.lead}>{summary}</p>
      <div className={styles.detailGrid}>
        <div className={styles.stat}>
          <strong>{match.statusType === "unknown" ? "—" : match.played ? (language === "es-cl" ? "Sí" : "Yes") : language === "es-cl" ? "No" : "No"}</strong>
          <span>{language === "es-cl" ? "Jugó" : "Played"}</span>
        </div>
        <div className={styles.stat}>
          <strong>{match.started === true ? (language === "es-cl" ? "Sí" : "Yes") : match.started === false ? (language === "es-cl" ? "No" : "No") : "—"}</strong>
          <span>{language === "es-cl" ? "Titular" : "Started"}</span>
        </div>
        <div className={styles.stat}>
          <strong>{match.minutes ?? "—"}</strong>
          <span>{language === "es-cl" ? "Minutos" : "Minutes"}</span>
        </div>
        <div className={styles.stat}>
          <strong>{match.goals}</strong>
          <span>{language === "es-cl" ? "Goles" : "Goals"}</span>
        </div>
        <div className={styles.stat}>
          <strong>{match.assists}</strong>
          <span>{language === "es-cl" ? "Asistencias" : "Assists"}</span>
        </div>
        <div className={styles.stat}>
          <strong>{match.yellowCards + match.redCards}</strong>
          <span>{language === "es-cl" ? "Tarjetas" : "Cards"}</span>
        </div>
      </div>
      {match.opponent ? (
        <p className={styles.summary}>
          {language === "es-cl" ? "Rival: " : "Opponent: "}
          {match.opponent}
        </p>
      ) : null}
    </InnerPage>
  );
}
