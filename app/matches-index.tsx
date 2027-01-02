import Link from "next/link";
import InnerPage from "./inner-page";
import styles from "./seo-pages.module.css";
import { getBenMatches } from "../lib/match-catalog";
import { benLanguagePaths } from "../lib/seo";
import { displayMatchNames } from "../lib/match-display";
import { buildMatchSummary, formatMatchDate, scoreLabel } from "../lib/match-record";
import { benPersonJsonLd, benSportsEventJsonLd, benWebsiteJsonLd, matchPageUrl } from "../lib/json-ld";

export const dynamic = "force-dynamic";

export default async function MatchesIndex({ language }: { language: "es-cl" | "en-uk" }) {
  const matches = await getBenMatches();
  const paths = benLanguagePaths(language);
  const locale = language === "es-cl" ? "es-CL" : "en-GB";
  const timeZone = language === "es-cl" ? "America/Santiago" : "Europe/London";

  return (
    <InnerPage
      language={language}
      jsonLd={[
        benPersonJsonLd(),
        benWebsiteJsonLd(),
        ...matches.map((match) => benSportsEventJsonLd(match, matchPageUrl(match.slug, language), language))
      ]}
    >
      <h1 className={styles.pageTitle}>
        {language === "es-cl" ? "Partidos de Ben Brereton Díaz" : "Ben Brereton Díaz matches"}
      </h1>
      <p className={styles.lead}>
        {language === "es-cl"
          ? "Cada partido con datos confirmados: rival, fecha, competición, si jugó, minutos, goles, asistencias y tarjetas."
          : "Every completed match with confirmed data: opponent, date, competition, appearance, minutes, goals, assists and cards."}
      </p>
      {matches.length === 0 ? (
        <p className={styles.empty}>
          {language === "es-cl"
            ? "Todavía no hay partidos con datos suficientes para publicar."
            : "No matches with enough confirmed data are available yet."}
        </p>
      ) : (
        <ul className={styles.list}>
          {matches.map((match) => {
            const display = displayMatchNames(match, language);
            return (
            <li key={match.id}>
              <Link className={styles.cardLink} href={paths.match(match.slug)}>
                <div className={styles.meta}>
                  {formatMatchDate(match.kickoff, locale, timeZone)}
                  {display.competition ? ` · ${display.competition}` : ""}
                </div>
                <h2 className={styles.matchTitle}>
                  {display.home} {scoreLabel(match) || "vs"} {display.away}
                </h2>
                <p className={styles.summary}>
                  {buildMatchSummary(display, "Ben Brereton Díaz", language === "es-cl" ? "es" : "en")}
                </p>
              </Link>
            </li>
            );
          })}
        </ul>
      )}
    </InnerPage>
  );
}
