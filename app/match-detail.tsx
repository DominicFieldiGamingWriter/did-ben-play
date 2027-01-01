import Link from "next/link";
import { notFound } from "next/navigation";
import InnerPage from "./inner-page";
import styles from "./seo-pages.module.css";
import { getBenMatch, getBenMatches } from "../lib/match-catalog";
import { displayMatchNames } from "../lib/match-display";
import {
  buildMatchSummary,
  formatMatchDate,
  isIndexableMatch,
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

function matchLinkLabel(match: MatchRecord, language: "es-cl" | "en-uk") {
  const display = displayMatchNames(match, language);
  const score = scoreLabel(match);
  return `${display.home} ${score || "vs"} ${display.away}`;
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
  const display = displayMatchNames(match, language);
  const summary = buildMatchSummary(display, "Ben Brereton Díaz", language === "es-cl" ? "es" : "en");
  const pageUrl = matchPageUrl(match.slug, language);
  const paths = benLanguagePaths(language);
  const neighbors = matchNeighbors(matches, match.slug);
  const breadcrumb = `${display.home} vs ${display.away}`;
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
        benSportsEventJsonLd(display, pageUrl, language),
        benBreadcrumbJsonLd(language, breadcrumb, pageUrl)
      ]}
    >
      <nav className={styles.breadcrumbs} aria-label={language === "es-cl" ? "Migas de pan" : "Breadcrumb"}>
        <Link href={paths.home}>{copy.home}</Link>
        <span aria-hidden="true">→</span>
        <Link href={paths.matches}>{copy.matches}</Link>
        <span aria-hidden="true">→</span>
        <span>{breadcrumb}</span>
      </nav>
      <p className={styles.meta}>
        {formatMatchDate(match.kickoff, locale, timeZone)}
        {display.competition ? ` · ${display.competition}` : ""}
      </p>
      <h1 className={styles.pageTitle}>
        {language === "es-cl" ? "¿Jugó Ben? " : "Did Ben play? "}
        {display.home} {scoreLabel(match) || "vs"} {display.away}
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
      {display.opponent ? (
        <p className={styles.summary}>
          {language === "es-cl" ? "Rival: " : "Opponent: "}
          {display.opponent}
        </p>
      ) : null}
      {(neighbors.previous || neighbors.next) && (
        <nav className={styles.matchPager} aria-label={language === "es-cl" ? "Partidos cercanos" : "Nearby matches"}>
          {neighbors.previous ? (
            <Link href={paths.match(neighbors.previous.slug)}>
              ← {copy.previous}: {matchLinkLabel(neighbors.previous, language)}
            </Link>
          ) : (
            <span />
          )}
          {neighbors.next ? (
            <Link href={paths.match(neighbors.next.slug)}>
              {copy.next}: {matchLinkLabel(neighbors.next, language)} →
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
                <Link href={paths.match(related.slug)}>{matchLinkLabel(related, language)}</Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </InnerPage>
  );
}
