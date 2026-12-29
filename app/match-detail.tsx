import Link from "next/link";
import { notFound } from "next/navigation";
import InnerPage from "./inner-page";
import styles from "./seo-pages.module.css";
import { getBenMatch, getBenMatches } from "../lib/match-catalog";
import {
  buildMatchSummary,
  formatMatchDate,
  isIndexableMatch,
  matchBreadcrumbName,
  matchNeighbors,
  scoreLabel,
  type MatchRecord
} from "../lib/match-record";
import { benLanguagePaths } from "../lib/seo";
import {
  benBreadcrumbJsonLd,
  benPersonJsonLd,
  benSportsEventJsonLd,
  matchPageUrl
} from "../lib/json-ld";

function matchLinkLabel(match: MatchRecord) {
  const score = scoreLabel(match);
  return `${match.home} ${score || "vs"} ${match.away}`;
}

export default async function MatchDetail({
  language,
  slug
}: {
  language: "es-cl" | "en-uk";
  slug: string;
}) {
  const [match, matches] = await Promise.all([getBenMatch(slug), getBenMatches()]);
  if (!isIndexableMatch(match)) notFound();

  const locale = language === "es-cl" ? "es-CL" : "en-GB";
  const timeZone = language === "es-cl" ? "America/Santiago" : "Europe/London";
  const summary = buildMatchSummary(match, "Ben Brereton Díaz", language === "es-cl" ? "es" : "en");
  const pageUrl = matchPageUrl(match.slug, language);
  const paths = benLanguagePaths(language);
  const neighbors = matchNeighbors(matches, match.slug);
  const copy =
    language === "es-cl"
      ? {
          previous: "Partido anterior",
          next: "Partido siguiente",
          related: "Partidos relacionados",
          home: "Inicio",
          matches: "Partidos"
        }
      : {
          previous: "Previous match",
          next: "Next match",
          related: "Related matches",
          home: "Home",
          matches: "Matches"
        };

  return (
    <InnerPage
      language={language}
      jsonLd={[
        benPersonJsonLd(),
        benSportsEventJsonLd(match, pageUrl),
        benBreadcrumbJsonLd(language, matchBreadcrumbName(match), pageUrl)
      ]}
    >
      <nav className={styles.breadcrumbs} aria-label={language === "es-cl" ? "Migas de pan" : "Breadcrumb"}>
        <Link href={paths.home}>{copy.home}</Link>
        <span aria-hidden="true">→</span>
        <Link href={paths.matches}>{copy.matches}</Link>
        <span aria-hidden="true">→</span>
        <span>{matchBreadcrumbName(match)}</span>
      </nav>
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
      {(neighbors.previous || neighbors.next) && (
        <nav className={styles.matchPager} aria-label={language === "es-cl" ? "Partidos cercanos" : "Nearby matches"}>
          {neighbors.previous ? (
            <Link href={paths.match(neighbors.previous.slug)}>
              ← {copy.previous}: {matchLinkLabel(neighbors.previous)}
            </Link>
          ) : (
            <span />
          )}
          {neighbors.next ? (
            <Link href={paths.match(neighbors.next.slug)}>
              {copy.next}: {matchLinkLabel(neighbors.next)} →
            </Link>
          ) : null}
        </nav>
      )}
      {neighbors.related.length > 0 ? (
        <section className={styles.relatedMatches}>
          <h2 className={styles.relatedHeading}>{copy.related}</h2>
          <ul className={styles.relatedList}>
            {neighbors.related.map((related) => (
              <li key={related.id}>
                <Link href={paths.match(related.slug)}>{matchLinkLabel(related)}</Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </InnerPage>
  );
}
