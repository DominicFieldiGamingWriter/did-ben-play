"use client";

import styles from "./mockup/mockup.module.css";

type Language = "es-cl" | "en-uk";

type Appearance = {
  played: boolean;
  started: boolean;
  summary?: string | null;
  minutes?: number | null;
  subbedOnMinute?: number | null;
  subbedOffMinute?: number | null;
};

type Props = {
  language: Language;
  homeTeam: string;
  awayTeam: string;
  homeScore: string;
  awayScore: string;
  appearance: Appearance;
  siteUrl: string;
};

function appearancePhrase(appearance: Appearance, spanish: boolean) {
  const notInSquad = /not in the squad/i.test(appearance.summary ?? "");
  if (notInSquad) return spanish ? "no estuvo en la convocatoria" : "was not in the squad";
  if (appearance.subbedOnMinute !== null && appearance.subbedOnMinute !== undefined) {
    return spanish ? "entró desde la banca" : "came on as a substitute";
  }
  if (!appearance.played) {
    return spanish ? "quedó en la banca sin ingresar" : "was an unused substitute";
  }
  if (appearance.started && appearance.subbedOffMinute !== null && appearance.subbedOffMinute !== undefined) {
    const minutes = appearance.minutes ?? appearance.subbedOffMinute;
    return spanish ? `fue titular y salió reemplazado tras ${minutes} minutos` : `started and was substituted off after ${minutes} minutes`;
  }
  if (appearance.started) return spanish ? "fue titular" : "started";
  return spanish ? "jugó" : "played";
}

function trackShare(platform: "facebook" | "x", language: Language) {
  if (typeof window === "undefined") return;
  const gtag = (window as typeof window & {
    gtag?: (command: string, action: string, params?: Record<string, unknown>) => void;
  }).gtag;
  gtag?.("event", "share_click", { platform, player: "Ben Brereton Díaz", language });
}

export default function ShareWidget({
  language,
  homeTeam,
  awayTeam,
  homeScore,
  awayScore,
  appearance,
  siteUrl
}: Props) {
  const spanish = language === "es-cl";
  const playerName = "Ben Brereton Díaz";
  const status = appearancePhrase(appearance, spanish);
  const playedText = appearance.played ? (spanish ? "Sí" : "Yes") : (spanish ? "No" : "No");
  const score = homeScore !== "—" && awayScore !== "—"
    ? `${homeScore}–${awayScore}`
    : (spanish ? "marcador pendiente" : "score pending");

  const facebookText = spanish
    ? `¿Jugó Ben? ${playedText}. ${playerName} ${status} en ${homeTeam} vs ${awayTeam} (${score}). Revisa su participación, minutos jugados, goles y asistencias en DidBenPlay: ${siteUrl}`
    : `Did Ben play? ${playedText}. ${playerName} ${status} in ${homeTeam} vs ${awayTeam} (${score}). See his appearance, minutes played, goals and assists on DidBenPlay: ${siteUrl}`;

  const xText = spanish
    ? `¿Jugó Ben? ${playedText}. ${playerName} ${status} en ${homeTeam} vs ${awayTeam} (${score}). ${siteUrl}`
    : `Did Ben play? ${playedText}. ${playerName} ${status} in ${homeTeam} vs ${awayTeam} (${score}). ${siteUrl}`;

  const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(siteUrl)}&quote=${encodeURIComponent(facebookText)}`;
  const xUrl = `https://x.com/intent/post?text=${encodeURIComponent(xText)}`;

  return (
    <section className={styles.shareSection} aria-labelledby="ben-share-title">
      <div className={styles.shareWidget}>
        <div className={styles.shareWidgetHeader}>
          <h2 className={styles.shareWidgetTitle} id="ben-share-title">
            {spanish ? "Apoya a Ben – comparte su último partido" : "Show your support for Ben – share his latest match"}
          </h2>
        </div>
        <div className={styles.shareButtons}>
          <a
            className={styles.shareButton}
            href={facebookUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={spanish ? "Compartir este partido en Facebook" : "Share this match on Facebook"}
            onClick={() => trackShare("facebook", language)}
          >
            FACEBOOK
          </a>
          <a
            className={styles.shareButton}
            href={xUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={spanish ? "Compartir este partido en X" : "Share this match on X"}
            onClick={() => trackShare("x", language)}
          >
            X (TWITTER)
          </a>
        </div>
      </div>
    </section>
  );
}
