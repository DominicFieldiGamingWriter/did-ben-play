import type { LanguageCode } from "../lib/ben-language";
import { getBenTranslation } from "../lib/ben-language";
import {
  formatPlayerOddsPrice,
  PLAYER_ODDS_MARKET_ORDER,
  playerOddsPricesForNextMatch,
  type PlayerOddsMarketKey
} from "../lib/player-odds-display";
import styles from "./mockup/mockup.module.css";

const MARKET_LABEL_KEYS: Record<PlayerOddsMarketKey, string> = {
  first_goalscorer: "playerOddsFirstGoalscorer",
  anytime_goalscorer: "playerOddsAnytimeGoalscorer",
  to_be_booked: "playerOddsToBeBooked",
  player_to_assist: "playerOddsToAssist"
};

function PlayerOddsTile({
  href,
  label,
  price
}: {
  href: string;
  label: string;
  price: string;
}) {
  return (
    <a
      className={styles.playerOddsTile}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open betting link for ${label} odds`}
    >
      <span>{label}</span>
      <strong>{price}</strong>
    </a>
  );
}

export default function PlayerOddsCard({
  language,
  affiliateUrl,
  playerOdds,
  nextMatchLabel,
  nextKickoff,
  playerName
}: {
  language: LanguageCode;
  affiliateUrl: string;
  playerOdds: unknown;
  nextMatchLabel: string | null;
  nextKickoff: string | null;
  playerName: string;
}) {
  const t = (key: string, fallback?: string) => getBenTranslation(language, key, fallback);
  const unavailableLabel = t("playerOddsUnavailable");
  const prices = playerOddsPricesForNextMatch(playerOdds, nextMatchLabel, nextKickoff);
  const subtitle = nextMatchLabel
    ? `${nextMatchLabel} · ${playerName}`
    : playerName;

  return (
    <section className={`${styles.panel} ${styles.playerOddsPanel}`}>
      <div className={styles.playerOddsHeader}>
        <div className={styles.playerOddsKicker}>{t("playerOddsKicker")}</div>
        <h2 className={styles.panelHeading}>{t("playerOddsHeading")}</h2>
        <div className={styles.playerOddsSubtitle}>{subtitle}</div>
      </div>

      <div className={styles.playerOddsGrid}>
        {PLAYER_ODDS_MARKET_ORDER.map((market) => {
          const label = t(MARKET_LABEL_KEYS[market]);
          return (
            <PlayerOddsTile
              key={market}
              href={affiliateUrl}
              label={label}
              price={formatPlayerOddsPrice(prices[market], unavailableLabel)}
            />
          );
        })}
      </div>

      <div className={styles.playerOddsFooter}>
        <p className={styles.playerOddsFootnote}>{t("playerOddsFootnote")}</p>
        <a
          className={styles.playerOddsCta}
          href={affiliateUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("playerOddsCta")}
        </a>
      </div>
    </section>
  );
}
