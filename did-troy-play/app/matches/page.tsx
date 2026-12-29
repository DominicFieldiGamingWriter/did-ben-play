import type { Metadata } from "next";
import Link from "next/link";
import InnerPage from "../inner-page";
import styles from "../seo-pages.module.css";
import { getTroyMatches } from "../../lib/match-catalog";
import { buildMatchSummary, formatMatchDate, scoreLabel } from "../../lib/match-record";
import { troyPersonJsonLd, troyWebsiteJsonLd } from "../../lib/json-ld";
import { staticTroyMetadata } from "../../lib/page-metadata";

export const dynamic = "force-dynamic";
export const metadata: Metadata = staticTroyMetadata("matches");

export default async function MatchesPage() {
  const matches = await getTroyMatches();
  return (
    <InnerPage jsonLd={[troyPersonJsonLd(), troyWebsiteJsonLd()]}>
      <h1 className={styles.pageTitle}>Troy Parrott matches</h1>
      <p className={styles.lead}>
        Every completed match with confirmed data: opponent, date, competition, appearance, minutes, goals, assists and cards.
      </p>
      {matches.length === 0 ? (
        <p className={styles.empty}>No matches with enough confirmed data are available yet.</p>
      ) : (
        <ul className={styles.list}>
          {matches.map((match) => (
            <li key={match.id}>
              <Link className={styles.cardLink} href={`/matches/${match.slug}`}>
                <div className={styles.meta}>
                  {formatMatchDate(match.kickoff, "en-IE", "Europe/Dublin")}
                  {match.competition ? ` · ${match.competition}` : ""}
                </div>
                <h2 className={styles.matchTitle}>
                  {match.home} {scoreLabel(match) || "vs"} {match.away}
                </h2>
                <p className={styles.summary}>{buildMatchSummary(match, "Troy Parrott", "en")}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </InnerPage>
  );
}
