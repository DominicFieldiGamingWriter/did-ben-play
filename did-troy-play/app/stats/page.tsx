import type { Metadata } from "next";
import Link from "next/link";
import InnerPage from "../inner-page";
import styles from "../seo-pages.module.css";
import { getTroySeasonStats } from "../../lib/match-catalog";
import { seasonStartIso } from "../../lib/match-record";
import { troyPersonJsonLd } from "../../lib/json-ld";
import { staticTroyMetadata } from "../../lib/page-metadata";

export const dynamic = "force-dynamic";
export const metadata: Metadata = staticTroyMetadata("stats");

export default async function StatsPage() {
  const { matches, stats } = await getTroySeasonStats();
  const seasonStart = seasonStartIso().slice(0, 10);
  return (
    <InnerPage jsonLd={[troyPersonJsonLd()]}>
      <h1 className={styles.pageTitle}>Troy Parrott season stats</h1>
      <p className={styles.lead}>
        Troy&apos;s minutes, goals, assists and appearances since {seasonStart}, using matches with confirmed data.
      </p>
      <div className={styles.statsGrid}>
        <div className={styles.stat}><strong>{stats.matches}</strong><span>Matches</span></div>
        <div className={styles.stat}><strong>{stats.played}</strong><span>Played</span></div>
        <div className={styles.stat}><strong>{stats.started}</strong><span>Starts</span></div>
        <div className={styles.stat}><strong>{stats.minutes}</strong><span>Minutes</span></div>
        <div className={styles.stat}><strong>{stats.goals}</strong><span>Goals</span></div>
        <div className={styles.stat}><strong>{stats.assists}</strong><span>Assists</span></div>
      </div>
      <p className={styles.lead} style={{ marginTop: 22 }}>
        <Link href="/matches">See the {matches.length} matches from this season</Link>
      </p>
    </InnerPage>
  );
}
