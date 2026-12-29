import Image from "next/image";
import Link from "next/link";
import { LanguageProvider, LanguageToggle } from "./language";
import { getBenTranslation, type LanguageCode } from "../lib/ben-language";
import ShareWidget from "./share-widget";
import SiteFooter from "./site-footer";
import SiteNav from "./site-nav";
import SelectionStatusCard from "./selection-status-card";
import styles from "./mockup/mockup.module.css";
import { filterUpcomingFixtures, groupUpcomingFixtures } from "../lib/upcoming-fixture-groups";
import { getEventOddsAllMarkets, getEventPlayerRating, getLeagueById } from "../lib/bsd";
import { parseConsensusFootballOdds } from "../lib/football-odds";
import { isClubFriendlyMatch } from "../lib/club-friendlies";
import { recordsFromSnapshot, scoreLabel, type MatchRecord } from "../lib/match-record";
import { benLanguagePaths } from "../lib/seo";

const BEN_AFFILIATE_URL = "https://bw-prm.com/generic-sport/?p=%2Fregistration%2F&s1=didbenplay&s2=ben-bet-button&id=3tre";
const ODDS_AFFILIATE_URL: string | null = BEN_AFFILIATE_URL;
const BEN_CURRENT_MATCH_AFFILIATE_URL: string | null = BEN_AFFILIATE_URL;

function MiniOddsLink({
  label,
  price,
  compact = false
}: {
  label: string;
  price: string;
  compact?: boolean;
}) {
  const content = compact
    ? <strong>{price}</strong>
    : (
        <>
          <span>{label}</span>
          <strong>{price}</strong>
        </>
      );

  if (!ODDS_AFFILIATE_URL) {
    return (
      <span
        className={styles.miniOddPending}
        aria-disabled="true"
        title="Affiliate link will be added when available"
      >
        {content}
      </span>
    );
  }

  return (
    <a
      className={styles.miniOddLink}
      href={ODDS_AFFILIATE_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open betting link for ${label} odds`}
    >
      {content}
    </a>
  );
}

function OddsButton({ label, price }: { label: string; price: string }) {
  const content = (
    <>
      <span>{label}</span>
      <strong>{price}</strong>
    </>
  );

  if (!ODDS_AFFILIATE_URL) {
    return (
      <div
        className={`${styles.odd} ${styles.oddAffiliatePending}`}
        aria-disabled="true"
        title="Ben's affiliate link will be added when available"
      >
        {content}
      </div>
    );
  }

  return (
    <a
      className={`${styles.odd} ${styles.oddAffiliateLink}`}
      href={ODDS_AFFILIATE_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open betting link for ${label.toLowerCase()} odds`}
    >
      {content}
    </a>
  );
}


import { unstable_cache } from "next/cache";
import { getSupabaseAdmin } from "../lib/supabase";
import { isSameFixtureInstance, isSelectionForFixtureInstance } from "../lib/fixture-lifecycle";
import { getSharedLiveFixture } from "../lib/shared-live-fixtures";


const getCachedPlayerPage = unstable_cache(
  async () => {
    const { data, error } =
      await getSupabaseAdmin()
        .from("player_page")
        .select("*")
        .eq("id", 1)
        .maybeSingle();

    if (error) {
      throw error;
    }

    return data;
  },
  ["ben-player-page"],
  {
    revalidate: 60,
    tags: ["ben-player-page"]
  }
);

export async function getBenShareMetadata(language: LanguageCode): Promise<{
  title: string;
  description: string;
  image: string;
}> {
  let data: any = null;
  try {
    data = await getCachedPlayerPage();
  } catch (error) {
    console.error("Ben social metadata lookup failed:", error);
  }

  const fixture = data?.last_fixture ?? null;
  const latestStatus =
    fixture?.player_status ??
    data?.player_status?.latest_match ??
    null;
  const appearance = getAppearance(fixture, latestStatus);
  const played = latestStatus?.played === true;
  const home = fixture ? teamName(fixture, "home") : "";
  const away = fixture ? teamName(fixture, "away") : "";
  const rawHomeScore = fixture ? scoreValue(fixture, "home") : null;
  const rawAwayScore = fixture ? scoreValue(fixture, "away") : null;
  const hasScore =
    rawHomeScore !== null &&
    rawHomeScore !== undefined &&
    rawAwayScore !== null &&
    rawAwayScore !== undefined &&
    String(rawHomeScore).trim() !== "" &&
    String(rawAwayScore).trim() !== "";
  const score = hasScore ? `${rawHomeScore}–${rawAwayScore}` : "";
  const hasMatch = Boolean(fixture && home && away && home !== "Unknown" && away !== "Unknown");
  const summary = String(appearance?.summary ?? latestStatus?.summary ?? "");
  const notInSquad = /not in the squad/i.test(summary);
  const started = appearance?.started === true;
  const subbedOn = appearance?.subbed_on_minute;
  const subbedOff = appearance?.subbed_off_minute;
  const minutes = appearance?.minutes ?? subbedOff;

  const statusEnglish = notInSquad
    ? "was not in the squad"
    : !played
      ? "was an unused substitute"
      : subbedOn !== null && subbedOn !== undefined
        ? "came on as a substitute"
        : started && subbedOff !== null && subbedOff !== undefined
          ? `started and was substituted off after ${minutes ?? "several"} minutes`
          : started
            ? "started"
            : "played";

  const statusSpanish = notInSquad
    ? "no fue convocado"
    : !played
      ? "quedó en la banca sin ingresar"
      : subbedOn !== null && subbedOn !== undefined
        ? "ingresó como suplente"
        : started && subbedOff !== null && subbedOff !== undefined
          ? `fue titular y salió reemplazado tras ${minutes ?? "varios"} minutos`
          : started
            ? "fue titular"
            : "jugó";

  const matchEnglish = hasMatch
    ? ` in ${home} vs ${away}${score ? ` (${score})` : ""}`
    : "";
  const matchSpanish = hasMatch
    ? ` en el partido entre ${home} y ${away}${score ? ` (${score})` : ""}`
    : "";

  const title = language === "es-cl"
    ? `¿Jugó Ben Brereton Díaz? ${played ? "Sí" : "No"}${hasMatch ? ` – ${home} ${score} ${away}`.replace(/\\s+/g, " ").trim() : ""}`
    : `Did Ben Brereton Díaz play? ${played ? "Yes" : "No"}${hasMatch ? ` – ${home} ${score} ${away}`.replace(/\\s+/g, " ").trim() : ""}`;

  const description = language === "es-cl"
    ? hasMatch
      ? `Ben Brereton Díaz ${statusSpanish}${matchSpanish}. Revisa sus minutos, goles y asistencias en DidBenPlay.`
      : "¿Jugó Ben Brereton Díaz en su último partido? Revisa su participación, minutos, goles y asistencias en DidBenPlay."
    : hasMatch
      ? `Ben Brereton Díaz ${statusEnglish}${matchEnglish}. See his appearance, minutes played, goals and assists on DidBenPlay.`
      : "Did Ben Brereton Díaz play in his latest match? See his appearance, minutes played, goals and assists on DidBenPlay.";

  return {
    title,
    description,
    image: played ? "/ben-happy.png" : "/ben-serious.png"
  };
}


function dateValue(value: any): string | null {
  if (!value) return null;

  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "object") {
    return (
      value?.kickoff_at ??
      value?.kickoff ??
      value?.event_date ??
      value?.date ??
      value?.start_time ??
      value?.time?.kickoff_at ??
      null
    );
  }

  return null;
}

function rawTeamValue(
  fixture: any,
  side: "home" | "away"
) {
  return (
    fixture?.[side] ??
    fixture?.[`${side}_team`] ??
    fixture?.[`${side}Team`] ??
    fixture?.teams?.[side] ??
    fixture?.participants?.[side] ??
    null
  );
}

function teamName(
  fixture: any,
  side: "home" | "away"
): string {
  const team =
    rawTeamValue(
      fixture,
      side
    );

  const candidates = [
    typeof team === "string" ? team : null,
    team?.name,
    team?.team_name,
    team?.team?.name,
    fixture?.[`${side}_team_name`],
    fixture?.[`${side}_name`]
  ];

  for (const value of candidates) {
    if (
      typeof value === "string" &&
      value.trim()
    ) {
      return value.trim();
    }
  }

  return "Unknown";
}

function fixtureName(
  fixture: any
): string {
  return (
    `${teamName(
      fixture,
      "home"
    )} vs ${teamName(
      fixture,
      "away"
    )}`
  );
}

function teamCode(value: any): string {
  const words = String(value ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length > 1) {
    return words.slice(0, 3).map(word => word[0]).join("").toUpperCase();
  }

  return (words[0] ?? "FC").slice(0, 3).toUpperCase();
}

function scoreValue(
  fixture: any,
  side: "home" | "away"
) {
  return (
    fixture?.[`${side}_score`] ??
    fixture?.score?.[side] ??
    fixture?.scores?.[side] ??
    null
  );
}

function formatDate(
  value: any,
  language: LanguageCode = "en-uk"
): string {
  const date =
    dateValue(value);

  if (!date) return "";

  const parsed =
    new Date(date);

  if (
    Number.isNaN(
      parsed.getTime()
    )
  ) {
    return "";
  }

  return new Intl.DateTimeFormat(
    language === "es-cl" ? "es-CL" : "en-GB",
    {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone:
        "Europe/London"
    }
  ).format(parsed);
}

function fixtureCompetitionName(fixture: any): string {
  const candidates = [
    fixture?.league?.name,
    fixture?.competition?.name,
    fixture?.tournament?.name,
    fixture?.league_name,
    fixture?.competition_name,
    fixture?.tournament_name,
    fixture?.league?.title,
    fixture?.competition?.title,
    fixture?.event?.league?.name,
    fixture?.event?.competition?.name,
    typeof fixture?.league === "string" ? fixture.league : null,
    typeof fixture?.competition === "string" ? fixture.competition : null
  ];
  const name = candidates.find(
    (value) => typeof value === "string" && value.trim().length > 0
  );
  return typeof name === "string" ? name.trim() : "";
}

function formatUKTime(
  value: any,
  language: LanguageCode = "en-uk"
): string {
  const date =
    dateValue(value);

  if (!date) return "";

  const parsed =
    new Date(date);

  if (
    Number.isNaN(
      parsed.getTime()
    )
  ) {
    return "";
  }

  return new Intl.DateTimeFormat(
    language === "es-cl" ? "es-CL" : "en-GB",
    {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone:
        "Europe/London"
    }
  ).format(parsed);
}

function formatChileTime(
  value: any,
  language: LanguageCode = "en-uk"
): string {
  const date =
    dateValue(value);

  if (!date) return "";

  const parsed =
    new Date(date);

  if (
    Number.isNaN(
      parsed.getTime()
    )
  ) {
    return "";
  }

  return new Intl.DateTimeFormat(
    language === "es-cl" ? "es-CL" : "en-GB",
    {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone:
        "America/Santiago"
    }
  ).format(parsed);
}

function formatDisplayKickoff(
  value: any,
  language: LanguageCode
): string {
  return language === "es-cl"
    ? formatChileTime(value, language)
    : formatUKTime(value, language);
}

function fixtureTimes(
  fixture: any,
  className = "times",
  language: LanguageCode = "en-uk"
) {
  const date =
    dateValue(fixture);

  if (!date) return null;

  return (
    <div className={className}>
      <span>
        {formatUKTime(
          fixture,
          language
        )}{" "}
        (UK Time)
      </span>

      <span>
        {formatChileTime(
          fixture,
          language
        )}{" "}
        (Chile)
      </span>
    </div>
  );
}

function fixtureTimestamp(
  fixture: any
): number {
  const date =
    dateValue(fixture);

  if (!date) return 0;

  const timestamp =
    new Date(date).getTime();

  return Number.isNaN(
    timestamp
  )
    ? 0
    : timestamp;
}

function isFreshLiveFixture(
  fixture: any
): boolean {
  const timestamp =
    fixtureTimestamp(
      fixture
    );

  if (!timestamp) {
    return false;
  }

  const now =
    Date.now();

  const status =
    String(
      fixture?.status ??
        fixture?.time?.status ??
        ""
    )
      .trim()
      .toLowerCase()
      .replace(
        /[^a-z0-9]+/g,
        ""
      );

  const liveStatuses = new Set([
    "live",
    "inprogress",
    "inplay",
    "1sthalf",
    "halftime",
    "2ndhalf",
    "extratime",
    "penaltyshootout",
    "overtime"
  ]);

  if (
    !liveStatuses.has(
      status
    )
  ) {
    return false;
  }

  const maxAgeMs =
    6 * 60 * 60 * 1000;

  const maxFutureMs =
    2 * 60 * 60 * 1000;

  return (
    timestamp >=
      now - maxAgeMs &&
    timestamp <=
      now + maxFutureMs
  );
}

function sortUpcomingFixtures(
  fixtures: any[]
) {
  return [...fixtures]
    .sort(
      (a, b) =>
        fixtureTimestamp(a) -
        fixtureTimestamp(b)
    );
}

function getAppearance(
  fixture: any,
  status: any
) {
  return (
    fixture?.player_status
      ?.appearance ??
    status?.appearance ??
    null
  );
}

function surname(
  name: any
): string {
  if (
    typeof name !== "string" ||
    !name.trim()
  ) {
    return "Unknown";
  }

  const parts =
    name.trim().split(
      /\s+/
    );

  return (
    parts[
      parts.length - 1
    ]
  );
}

function formatMinute(
  minute: any
): string {
  const value =
    Number(minute);

  return Number.isFinite(
    value
  )
    ? `${value}'`
    : "";
}

function getIncidents(
  fixture: any
): any[] {
  return Array.isArray(
    fixture?.incidents
  )
    ? fixture.incidents
    : [];
}

function isOwnGoal(
  goal: any
): boolean {
  if (goal?.is_own_goal === true) {
    return true;
  }

  const values = [
    goal?.goal_type,
    goal?.goalType,
    goal?.goal?.type,
    goal?.goal?.goal_type,
    goal?.subtype,
    goal?.type_name
  ];

  return values.some(
    (value: any) =>
      String(
        value ??
        ""
      )
        .trim()
        .toLowerCase()
        .replace(
          /[-_ ]/g,
          ""
        )
        .includes("owngoal")
  );
}

function cleanScorerName(
  name: any
): string {
  if (
    typeof name !== "string" ||
    !name.trim()
  ) {
    return "Unknown";
  }

  const cleaned =
    name
      .replace(
        /\(\s*og\s*\)/gi,
        ""
      )
      .replace(
        /\s+/g,
        " "
      )
      .trim();

  return surname(
    cleaned
  );
}

function formatGoal(
  goal: any
): string {
  const scorer =
    cleanScorerName(
      goal?.player_name
    );

  const og =
    isOwnGoal(goal)
      ? " (OG)"
      : "";

  return `${scorer}${og} ${formatMinute(
    goal?.minute
  )}`;
}

function getMatchEvents(
  fixture: any
) {
  const incidents =
    getIncidents(
      fixture
    );

  const goals =
    incidents
      .filter(
        (incident) =>
          incident?.type ===
          "goal"
      )
      .sort(
        (a, b) =>
          Number(
            a?.minute ??
            9999
          ) -
          Number(
            b?.minute ??
            9999
          )
      );

  const assists =
    goals.filter(
      (goal) =>
        goal?.assist_name
    );

  const cards =
    incidents.filter(
      (incident) =>
        incident?.type ===
        "card"
    );

  const redCards =
    cards
      .filter(
        (card) => {
          const type =
            String(
              card?.card_type ??
              ""
            ).toLowerCase();

          return (
            type.includes(
              "red"
            ) ||
            type.includes(
              "second"
            )
          );
        }
      )
      .sort(
        (a, b) =>
          Number(
            a?.minute ??
            9999
          ) -
          Number(
            b?.minute ??
            9999
          )
      );

  return {
    goals,
    assists,
    redCards
  };
}

function numericPrice(value: any): number | null {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function formatOddsPrice(value: any): string {
  const price = numericPrice(value);
  return price !== null ? price.toFixed(2) : "—";
}

function hasComplete1X2(odds: any): boolean {
  return (
    numericPrice(odds?.home) !== null &&
    numericPrice(odds?.draw) !== null &&
    numericPrice(odds?.away) !== null
  );
}

function hasAnyBTTS(odds: any): boolean {
  return (
    numericPrice(odds?.yes) !== null ||
    numericPrice(odds?.no) !== null
  );
}

function hasAnyDrawNoBet(odds: any): boolean {
  return (
    numericPrice(odds?.home) !== null ||
    numericPrice(odds?.away) !== null
  );
}

function hasAnyOverUnder25(odds: any): boolean {
  return (
    numericPrice(odds?.over) !== null ||
    numericPrice(odds?.under) !== null
  );
}

function hasAnyAsianHandicap(odds: any): boolean {
  return (
    numericPrice(odds?.home) !== null ||
    numericPrice(odds?.away) !== null
  );
}

function formatAsianHandicapLabel(
  side: "home" | "away",
  odds: any,
  language: LanguageCode
): string {
  const sideLabel = getBenTranslation(
    language,
    side === "home" ? "oddsHome" : "oddsAway"
  );
  const homeLine = Number(odds?.line);
  if (!Number.isFinite(homeLine)) return sideLabel;

  const sideLine = side === "home" ? homeLine : -homeLine;
  const amountNumber = Number(Math.abs(sideLine).toFixed(2));
  const amount = language === "es-cl"
    ? amountNumber.toString().replace(".", ",")
    : amountNumber.toString();
  const sign = sideLine > 0 ? "+" : sideLine < 0 ? "-" : "";
  return `${sideLabel} ${sign}${amount}`;
}

function isChileFixture(fixture: any): boolean {
  const type = String(
    fixture?.tracked_team_type ??
      fixture?.team_type ??
      fixture?.fixture_type ??
      ""
  ).toLowerCase();

  if (type === "national") {
    return true;
  }

  const trackedName = String(
    fixture?.tracked_team_name ??
      fixture?.team_name ??
      ""
  ).toLowerCase();

  if (trackedName.includes("chile")) {
    return true;
  }

  const homeName = String(
    fixture?.home_name ??
      fixture?.home_team_name ??
      fixture?.home?.name ??
      ""
  ).toLowerCase();

  const awayName = String(
    fixture?.away_name ??
      fixture?.away_team_name ??
      fixture?.away?.name ??
      ""
  ).toLowerCase();

  return homeName === "chile" || awayName === "chile";
}

async function getConsensusMatchOdds(
  fixture: any
) {
  const fixtureId = Number(fixture?.id ?? fixture?.event_id);

  if (!Number.isSafeInteger(fixtureId) || fixtureId <= 0) {
    return null;
  }

  try {
    // One cached all-markets request per fixture feeds the next-match card
    // and upcoming-fixture odds, exactly as on DidHamzaPlay.
    const oddsPayload = await getEventOddsAllMarkets(fixtureId);
    if (!oddsPayload) return null;

    return {
      fixtureId,
      ...parseConsensusFootballOdds(oddsPayload)
    };
  } catch (error) {
    console.error("Consensus odds request failed:", error);
    return null;
  }
}

function appearanceSummary(
  appearance: any,
  latestStatus: any
): string {
  if (
    !latestStatus?.played
  ) {
    if (
      appearance?.summary ===
      "Not in the squad."
    ) {
      return "Not in the squad.";
    }

    if (
      appearance?.subbed_on_minute !==
        null &&
      appearance?.subbed_on_minute !==
        undefined
    ) {
      return "Didn't start. Sub in.";
    }

    return "Didn't start. Didn't come on.";
  }

  const started =
    appearance?.started ===
    true;

  const subbedOn =
    appearance
      ?.subbed_on_minute ??
    null;

  const subbedOff =
    appearance
      ?.subbed_off_minute ??
    null;

  const minutes =
    appearance?.minutes ??
    null;

  if (
    started &&
    subbedOff !== null
  ) {
    return (
      `Started. Sub out. Played ${
        minutes ??
        subbedOff
      } mins.`
    );
  }

  if (started) {
    return (
      minutes !== null
        ? `Started. Played ${minutes} mins.`
        : "Started. Played."
    );
  }

  if (
    subbedOn !== null
  ) {
    return (
      minutes !== null
        ? `Didn't start. Sub in. Played ${minutes} mins.`
        : "Didn't start. Sub in."
    );
  }

  return "Played.";
}

function buildBenFacebookShareUrl(
  siteUrl: string,
  fixture: any,
  status: any
): string {
  const appearance = getAppearance(fixture, status);
  const versionParts = [
    fixture?.id ?? fixture?.event_id ?? "latest",
    scoreValue(fixture, "home") ?? "na",
    scoreValue(fixture, "away") ?? "na",
    status?.played === true ? "played" : status?.played === false ? "did-not-play" : "unknown",
    appearance?.started === true ? "started" : "not-started",
    appearance?.minutes ?? "na",
    appearance?.subbed_on_minute ?? "na",
    appearance?.subbed_off_minute ?? "na"
  ];
  const version = versionParts
    .map((part) => String(part).trim().replace(/[^a-zA-Z0-9-]/g, ""))
    .join("-");
  const shareUrl = new URL(siteUrl);
  shareUrl.searchParams.set("share", version);
  return shareUrl.toString();
}

export default async function BenPlayPage({ initialLanguage }: { initialLanguage: LanguageCode }) {
  const t = (key: string, fallback?: string) => getBenTranslation(initialLanguage, key, fallback);
  let data: any = null;

  try {
    data = await getCachedPlayerPage();
  } catch (error) {
    console.error(
      "Player page data lookup failed:",
      error
    );
  }

  if (!data) {
    return (
      <LanguageProvider initialLanguage={initialLanguage}>
        <main className={styles.root} lang={initialLanguage === "es-cl" ? "es-CL" : "en-GB"}>
          <div className={styles.shell}>
            <header className={styles.siteHeader}>
              <h1 className={styles.brandTitle}>
                {initialLanguage === "es-cl" ? <>¿JUGÓ <span>BEN</span>?</> : <>DID <span>BEN</span> PLAY?</>}
              </h1>
              <LanguageToggle />
            </header>
            <SiteNav language={initialLanguage} />
            <section className={styles.panel}>
              <h2 className={styles.panelHeading}>{t("dataUnavailable")}</h2>
              <p className={styles.sectionIntro}>{t("dataUnavailableDescription")}</p>
            </section>
          </div>
        </main>
      </LanguageProvider>
    );
  }

  const localLiveFixture = data.live_fixture ?? null;
  const localMonitorFixture = data.player_status?.post_match_refresh?.fixture ?? null;
  const nowForShared = Date.now();
  const nextStartedFixture = (Array.isArray(data.next_fixtures) ? data.next_fixtures : [])
    .filter((fixture: any) => fixture?.fixture_source !== "fotmob")
    .find((fixture: any) => {
      const id = Number(fixture?.id ?? fixture?.event_id);
      const kickoff = fixture?.time?.kickoff_at ?? fixture?.time?.start_time ??
        fixture?.kickoff_at ?? fixture?.kickoff ?? fixture?.event_date ?? fixture?.date ?? fixture?.start_time;
      const timestamp = typeof kickoff === "string" ? Date.parse(kickoff) : NaN;
      return Number.isSafeInteger(id) && id > 0 && Number.isFinite(timestamp) &&
        timestamp <= nowForShared + 2 * 60 * 60 * 1000 && timestamp >= nowForShared - 6 * 60 * 60 * 1000;
    });
  const sharedCandidate = localLiveFixture ?? localMonitorFixture ?? nextStartedFixture;
  const sharedCandidateId = Number(sharedCandidate?.id ?? sharedCandidate?.event_id);
  const sharedCandidateKickoff = sharedCandidate?.time?.kickoff_at ?? sharedCandidate?.time?.start_time ??
    sharedCandidate?.kickoff_at ?? sharedCandidate?.kickoff ?? sharedCandidate?.event_date ?? sharedCandidate?.date ?? sharedCandidate?.start_time;
  let sharedLiveSnapshot: any = null;
  let sharedLiveCheckedAt: string | null = null;
  if (Number.isSafeInteger(sharedCandidateId) && sharedCandidateId > 0 && typeof sharedCandidateKickoff === "string") {
    try {
      const shared = await getSharedLiveFixture(sharedCandidateId, sharedCandidateKickoff);
      const sharedAge = shared?.checked_at ? Date.now() - Date.parse(shared.checked_at) : Infinity;
      if (shared?.snapshot && sharedAge >= 0 && sharedAge <= 12 * 60 * 1000 &&
          ["live", "awaiting_final"].includes(shared.lifecycle_state)) {
        sharedLiveSnapshot = shared.snapshot;
        sharedLiveCheckedAt = shared.checked_at;
      }
    } catch (error) {
      console.error("Shared live fixture page read failed:", error);
    }
  }

  if (sharedLiveSnapshot) {
    data.live_fixture = {
      ...sharedLiveSnapshot,
      player_status: localLiveFixture?.player_status ?? localMonitorFixture?.player_status ?? null,
      targeted_checked_at: sharedLiveCheckedAt
    };
  } else if (sharedCandidate) {
    // The central record is authoritative. Never fall back to a stale site-local score.
    data.live_fixture = null;
  }

  const storedLiveFixture =
    data.live_fixture ??
    null;

  const postMatchRefreshState = data.player_status?.post_match_refresh ?? null;
  const storedLiveFixtureIsFresh = isFreshLiveFixture(storedLiveFixture);
  const monitoredLiveFixture = postMatchRefreshState?.active === true && postMatchRefreshState?.fixture &&
    isSameFixtureInstance(postMatchRefreshState.fixture, Number(postMatchRefreshState.fixture_id), postMatchRefreshState.kickoff_at)
    ? postMatchRefreshState.fixture : null;
  const liveFixture = sharedCandidate
    ? (sharedLiveSnapshot ? storedLiveFixture : null)
    : (storedLiveFixtureIsFresh ? storedLiveFixture : monitoredLiveFixture);
  const awaitingFullTimeResult = postMatchRefreshState?.active === true &&
    (postMatchRefreshState?.lifecycle_state === "awaiting_final" || !storedLiveFixtureIsFresh);

  const lastFixture =
    data.last_fixture ??
    null;

  const storedFixtures =
    Array.isArray(
      data.next_fixtures
    )
      ? data.next_fixtures
      : [];

  const activeLiveFixtureId = Number(liveFixture?.id ?? liveFixture?.event_id);
  const nextFixtures =
    sortUpcomingFixtures(
      filterUpcomingFixtures(storedFixtures, Date.now(), activeLiveFixtureId)
    );

  const next =
    nextFixtures[0] ??
    null;

  const upcomingFixtures =
    next
      ? nextFixtures.slice(1)
      : nextFixtures;

  const fixtureLeagueIds = Array.from(new Set(
    upcomingFixtures
      .map((fixture: any) => Number(fixture?.league_id ?? fixture?.league?.id))
      .filter((id: number) => Number.isSafeInteger(id) && id > 0)
  ));
  const leagueDetails = await Promise.all(
    fixtureLeagueIds.map(async (id: number) => [id, await getLeagueById(id)] as const)
  );
  const competitionNamesByLeagueId = new Map<number, string>(
    leagueDetails
      .map(([id, league]) => [id, typeof league?.name === "string" ? league.name.trim() : ""] as const)
      .filter((entry) => entry[1].length > 0)
  );

  const latestStatus =
    lastFixture?.player_status ??
    data.player_status
      ?.latest_match ??
    null;

  const languagePaths = benLanguagePaths(initialLanguage);
  const completedMatches = recordsFromSnapshot(data).filter((record) => !isClubFriendlyMatch(record));
  const latestMatchRecord = completedMatches[0] ?? null;
  const latestMatchHref = latestMatchRecord ? languagePaths.match(latestMatchRecord.slug) : null;
  const recentFormMatches = completedMatches.slice(0, 5);

  const benShareSiteUrl = new URL(
    languagePaths.home,
    process.env.SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.didbenplay.com"
  ).toString();
  const facebookShareUrl = buildBenFacebookShareUrl(benShareSiteUrl, lastFixture, latestStatus);

  const nextStatus =
    data.player_status
      ?.next_match ??
    null;

  const latestPlayed =
    latestStatus?.played ===
    true;

  const appearance =
    getAppearance(
      lastFixture,
      latestStatus
    );

  const benMatchRating =
    latestPlayed && Number(appearance?.minutes) >= 10
      ? await getEventPlayerRating(
          Number(lastFixture?.id ?? lastFixture?.event_id),
          Number(data.player_id)
        )
      : null;

  const events =
    getMatchEvents(
      lastFixture
    );

  const homeGoals = events.goals.filter(
    (goal: any) => goal?.is_home === true
  );

  const awayGoals = events.goals.filter(
    (goal: any) => goal?.is_home === false
  );

  const homeAssists = events.assists.filter(
    (goal: any) => goal?.is_home === true
  );

  const awayAssists = events.assists.filter(
    (goal: any) => goal?.is_home === false
  );
  const homeRedCards = events.redCards.filter(
    (card: any) => card?.is_home === true
  );
  const awayRedCards = events.redCards.filter(
    (card: any) => card?.is_home === false
  );
  const unassignedRedCards = events.redCards.filter(
    (card: any) => card?.is_home !== true && card?.is_home !== false
  );

  const benPlayerId =
    Number(
      data.player_id
    );

  const benScored =
    events.goals.some(
      (goal: any) =>
        Number(
          goal?.player_id
        ) === benPlayerId &&
        !isOwnGoal(goal)
    );

  const benAssisted =
    events.assists.some(
      (goal: any) =>
        Number(
          goal?.assist_id
        ) === benPlayerId
    );

  const latestDate =
    dateValue(
      lastFixture
    );

  const latestHomeScore = scoreValue(lastFixture, "home");
  const latestAwayScore = scoreValue(lastFixture, "away");

  const nextDate =
    dateValue(next);

  const nextFixtureId = Number(next?.id ?? next?.event_id) || null;
  const nextKickoffMinutes = nextDate && Number.isFinite(Date.parse(nextDate))
    ? (Date.parse(nextDate) - Date.now()) / 60000
    : null;
  const selectionWindowActive = nextKickoffMinutes !== null &&
    nextKickoffMinutes <= 65 && nextKickoffMinutes >= -120;

  const fixtureGroups = groupUpcomingFixtures(
    upcomingFixtures,
    isChileFixture,
    5
  );
  const clubUpcomingFixtures = fixtureGroups.club;
  const nationalUpcomingFixtures = fixtureGroups.national;
  const otherUpcomingFixtures = fixtureGroups.other;
  const listedUpcomingFixtures = [
    ...clubUpcomingFixtures,
    ...nationalUpcomingFixtures,
    ...otherUpcomingFixtures
  ];

  const fixturesForOdds = [
    ...(next ? [next] : []),
    ...listedUpcomingFixtures
  ];
  const fixtureOddsResults = await Promise.all(
    fixturesForOdds.map(async (fixture: any) => {
      const fixtureId = Number(fixture?.id ?? fixture?.event_id);
      return [
        fixtureId,
        fixtureId > 0 ? await getConsensusMatchOdds(fixture) : null
      ] as const;
    })
  );
  const fixtureOddsById = new Map<number, any>(
    fixtureOddsResults.filter(([fixtureId]) => fixtureId > 0)
  );
  const nextFixtureOdds = next
    ? fixtureOddsById.get(Number(next.id ?? next.event_id)) ?? null
    : null;

  const appearanceSummaryText =
    appearanceSummary(
      appearance,
      latestStatus
    );

  const liveStatus =
    liveFixture
      ?.player_status
      ?.status ??
    null;

  const liveFixtureId = Number(liveFixture?.id ?? liveFixture?.event_id);
  const liveFixtureKickoff = dateValue(liveFixture);
  const matchingLiveSelections = [
    data.player_status?.live_match,
    data.player_status?.next_match
  ].filter((selection: any) =>
    isSelectionForFixtureInstance(selection, liveFixtureId, liveFixtureKickoff)
  );
  const confirmedLiveSelection = matchingLiveSelections.find((selection: any) =>
    ["confirmed_start", "confirmed_bench", "confirmed_not_in_squad"].includes(
      String(selection?.status ?? selection?.type ?? "")
    )
  );
  const liveSelectionStatus = confirmedLiveSelection ?? matchingLiveSelections[0] ?? null;
  const liveSelectionType = String(liveSelectionStatus?.status ?? liveSelectionStatus?.type ?? "");
  const lineupFallbackStatus = liveSelectionType === "confirmed_start"
    ? "started"
    : ["confirmed_bench", "confirmed_not_in_squad"].includes(liveSelectionType)
      ? "not_playing"
      : "unknown";
  const liveFixtureCurrentStatus = String(liveFixture?.player_status?.current_status ?? "unknown");
  const liveCurrentStatus =
    liveFixtureCurrentStatus !== "unknown"
      ? liveFixtureCurrentStatus
      : lineupFallbackStatus;

  const liveCurrentStatusMinute =
    liveFixture
      ?.player_status
      ?.current_status_minute;

  const livePlayerStatusText = (() => {
    const messages: Record<string, string> = {
      started: t("liveStarted"),
      subbed_on: t("liveSubbedOn"),
      subbed_off: t("liveSubbedOff"),
      sent_off: t("liveSentOff"),
      not_playing: t("liveNotPlaying"),
      unknown: t("liveStatusUnconfirmed")
    };
    const message = messages[liveCurrentStatus] ?? messages.unknown;
    return message + (
      typeof liveCurrentStatusMinute === "number" && Number.isFinite(liveCurrentStatusMinute)
        ? ` · ${liveCurrentStatusMinute}'`
        : ""
    );
  })();

  const liveDate =
    dateValue(
      liveFixture
    );

  const liveHomeScore =
    scoreValue(
      liveFixture,
      "home"
    );

  const liveAwayScore =
    scoreValue(
      liveFixture,
      "away"
    );

  const postMatchFixtureId = Number(postMatchRefreshState?.fixture_id ?? liveFixture?.id ?? liveFixture?.event_id) || null;
  const postMatchKickoff = postMatchRefreshState?.kickoff_at ?? dateValue(liveFixture);
  const postMatchRefreshActive = Boolean(postMatchFixtureId && postMatchKickoff && (liveFixture || postMatchRefreshState?.active === true));
  const showRecentMatch = Boolean(lastFixture);
  const liveEvents = liveFixture
    ? getMatchEvents(liveFixture)
    : { goals: [], assists: [], redCards: [] };
  const liveMinute = Number(
    liveFixture?.current_minute ??
    liveFixture?.minute ??
    liveFixture?.time?.minute
  );
  const liveDetail = [
    formatDate(liveDate, initialLanguage),
    Number.isFinite(liveMinute) && liveMinute > 0 ? `${liveMinute}'` : null,
    (() => {
      const raw = String(liveFixture?.status ?? liveFixture?.time?.status ?? "LIVE");
      const normalised = raw.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
      if (normalised === "halftime") return t("halfTime");
      if (normalised === "fulltime") return t("fullTime");
      if (normalised === "firsthalf" || normalised === "1sthalf") return t("firstHalf");
      if (normalised === "secondhalf" || normalised === "2ndhalf") return t("secondHalf");
      if (normalised === "extratime") return t("extraTime");
      if (normalised === "penaltyshootout") return t("penaltyShootout");
      if (normalised === "live" || normalised === "inprogress" || normalised === "inplay") return t("live");
      return raw.trim().toUpperCase().replace(/_/g, " ");
    })()
  ].filter(Boolean).join(" · ");
  const liveStatusTone =
    liveCurrentStatus === "sent_off"
      ? styles.statusRed
      : liveCurrentStatus === "subbed_off" || liveCurrentStatus === "not_playing"
        ? styles.statusAmber
        : styles.statusGreen;

  return (
    <LanguageProvider initialLanguage={initialLanguage}>
    <main className={styles.root} lang={initialLanguage === "es-cl" ? "es-CL" : "en-GB"}>
      <div className={styles.shell}>
        <header className={styles.siteHeader}>
          <h1 className={styles.brandTitle}>{initialLanguage === "es-cl" ? <>¿JUGÓ <span>BEN</span>?</> : <>DID <span>BEN</span> PLAY?</>}</h1>
          <LanguageToggle />
          <div className={styles.playerHeaderStatus}>
            <Image
              className={styles.playerImage}
              src={latestPlayed ? "/ben-happy.png" : "/ben-serious.png"}
              alt={latestPlayed ? "Happy Ben Brereton Díaz" : "Serious Ben Brereton Díaz"}
              width={126}
              height={126}
              preload
            />
            <div className={latestPlayed ? styles.answerPillYes : styles.answerPillNo}>
              {initialLanguage === "es-cl" ? (latestPlayed ? t("yes") : t("no")) : latestPlayed ? "YES" : "NO"}
            </div>
          </div>
        </header>
        <SiteNav language={initialLanguage} />

        <div className={styles.pageSections}>
{liveFixture && (
            <section className={styles.livePanel}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.panelHeading}>{t("currentlyPlaying")}</h2>
                  <div className={styles.cardDetail}>{liveDetail || t("liveMatchUpdates")}</div>
                </div>
                <span className={awaitingFullTimeResult ? styles.awaitingFullTimeBadge : styles.liveBadge}>
                  {awaitingFullTimeResult ? t("awaitingFullTime") : t("live")}
                </span>
              </div>

              <div className={styles.scoreline + " " + styles.prominentTeams}>
                <div className={styles.team}>
                  
                  <strong>{teamName(liveFixture, "home")}</strong>
                </div>
                <strong className={styles.score}>
                  {liveHomeScore ?? "—"} – {liveAwayScore ?? "—"}
                </strong>
                <div className={styles.teamRight}>
                  <strong>{teamName(liveFixture, "away")}</strong>
                  
                </div>
              </div>

              <div className={styles.trackedPlayerRow}>
                <Image
                  className={styles.livePlayerMood}
                  src={liveCurrentStatus === "started" ? "/ben-happy.png" : "/ben-serious.png"}
                  alt={liveCurrentStatus === "started" ? t("benHappyAlt") : t("benDisappointedAlt")}
                  width={42}
                  height={42}
                />
                <span>{livePlayerStatusText}</span>
              </div>

              <div className={styles.eventList}>
                {liveEvents.goals.map((goal: any, index: number) => (
                  <div className={styles.eventRow} key={`goal-${index}`}>
                    <span>{formatMinute(goal.minute)}</span>
                    <strong>{t("goal")} · {goal.player_name || t("unknownPlayer")}{goal.is_home === true ? ` · ${teamName(liveFixture, "home")}` : goal.is_home === false ? ` · ${teamName(liveFixture, "away")}` : ""}</strong>
                    <b>{goal.is_home === true ? t("home") : goal.is_home === false ? t("away") : ""}</b>
                  </div>
                ))}
                {liveEvents.redCards.map((card: any, index: number) => (
                  <div className={styles.eventRow} key={`red-${index}`}>
                    <span>{formatMinute(card.minute)}</span>
                    <strong>{t("redCard")} · {card.player_name || t("unknownPlayer")}</strong>
                    <b>{t("redCard")}</b>
                  </div>
                ))}
                {liveEvents.goals.length === 0 && liveEvents.redCards.length === 0 && (
                  <div className={styles.eventRow}>
                    <span>—</span>
                    <strong>{t("noGoalsOrRedCards")}</strong>
                    <b> </b>
                  </div>
                )}
              </div>
              {BEN_CURRENT_MATCH_AFFILIATE_URL ? (
                <a
                  className={styles.benAffiliateLink}
                  href={BEN_CURRENT_MATCH_AFFILIATE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("betOnCurrentMatch")}
                </a>
              ) : null}
            </section>
          )}

          {showRecentMatch && (
            <section className={styles.panel}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.panelHeading}>
                    {latestMatchHref ? (
                      <Link className={styles.inlineMatchLink} href={latestMatchHref}>
                        {t("mostRecentMatch")}
                      </Link>
                    ) : (
                      t("mostRecentMatch")
                    )}
                  </h2>
                  <div className={styles.cardDetail}>
                    {latestDate ? formatDate(latestDate, initialLanguage) : t("dateUnavailable")}
                  </div>
                </div>
              </div>
              {latestMatchHref ? (
                <Link className={styles.inlineMatchLink} href={latestMatchHref}>
                  <div className={styles.scoreline + " " + styles.prominentTeams}>
                    <div className={styles.team}>
                      <strong>{teamName(lastFixture, "home")}</strong>
                    </div>
                    <strong className={styles.score}>
                      {latestHomeScore ?? "—"} – {latestAwayScore ?? "—"}
                    </strong>
                    <div className={styles.teamRight}>
                      <strong>{teamName(lastFixture, "away")}</strong>
                    </div>
                  </div>
                </Link>
              ) : (
                <div className={styles.scoreline + " " + styles.prominentTeams}>
                  <div className={styles.team}>
                    <strong>{teamName(lastFixture, "home")}</strong>
                  </div>
                  <strong className={styles.score}>
                    {latestHomeScore ?? "—"} – {latestAwayScore ?? "—"}
                  </strong>
                  <div className={styles.teamRight}>
                    <strong>{teamName(lastFixture, "away")}</strong>
                  </div>
                </div>
              )}

              <div className={styles.matchDetails}>
                <div className={styles.matchDetailCard}>
                  <div className={styles.matchDetailHeading}>{t("goalscorers")}</div>
                  <div className={styles.matchDetailSide}>
                    <span>{teamName(lastFixture, "home")}</span>
                    <strong>{homeGoals.length > 0 ? homeGoals.map((goal: any) => formatGoal(goal)).join(" · ") : t("noGoalOrAssistRecorded")}</strong>
                  </div>
                  <div className={styles.matchDetailSide}>
                    <span>{teamName(lastFixture, "away")}</span>
                    <strong>{awayGoals.length > 0 ? awayGoals.map((goal: any) => formatGoal(goal)).join(" · ") : t("noGoalOrAssistRecorded")}</strong>
                  </div>
                </div>

                <div className={styles.matchDetailCard}>
                  <div className={styles.matchDetailHeading}>{t("assists")}</div>
                  <div className={styles.matchDetailSide}>
                    <span>{teamName(lastFixture, "home")}</span>
                    <strong>{homeAssists.length > 0 ? homeAssists.map((goal: any) => `${surname(goal.assist_name)} ${formatMinute(goal.minute)}`).join(" · ") : t("noGoalOrAssistRecorded")}</strong>
                  </div>
                  <div className={styles.matchDetailSide}>
                    <span>{teamName(lastFixture, "away")}</span>
                    <strong>{awayAssists.length > 0 ? awayAssists.map((goal: any) => `${surname(goal.assist_name)} ${formatMinute(goal.minute)}`).join(" · ") : t("noGoalOrAssistRecorded")}</strong>
                  </div>
                </div>

                <div className={styles.matchDetailCard}>
                  <div className={styles.matchDetailHeading}>{t("redCards")}</div>
                  {homeRedCards.length + awayRedCards.length + unassignedRedCards.length > 0 ? (
                    <>
                      {homeRedCards.length > 0 && (
                        <div className={styles.matchDetailRedCardRow}>
                          <span>{teamName(lastFixture, "home")}</span>
                          <strong>{homeRedCards.map((card: any) => `${surname(card.player_name)} ${formatMinute(card.minute)}`).join(" · ")}</strong>
                        </div>
                      )}
                      {awayRedCards.length > 0 && (
                        <div className={styles.matchDetailRedCardRow}>
                          <span>{teamName(lastFixture, "away")}</span>
                          <strong>{awayRedCards.map((card: any) => `${surname(card.player_name)} ${formatMinute(card.minute)}`).join(" · ")}</strong>
                        </div>
                      )}
                      {unassignedRedCards.length > 0 && (
                        <div className={styles.matchDetailRedCardRow}>
                          <span>{t("teamNotIdentified")}</span>
                          <strong>{unassignedRedCards.map((card: any) => `${surname(card.player_name)} ${formatMinute(card.minute)}`).join(" · ")}</strong>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className={styles.matchDetailRedCardRow}>
                      <span>—</span>
                      <strong>{t("noRedCards")}</strong>
                    </div>
                  )}
                </div>
              </div>

              <div className={styles.appearanceBlock}>
                <div className={styles.sectionTop}>
                  <h3>{t("appearanceDetails")}</h3>
                </div>
                <div className={styles.appearanceGrid}>
                  <div>
                    <span>{t("started")}</span>
                    <strong>{appearance?.started === true ? t("yes") : t("no")}</strong>
                  </div>
                  <div>
                    <span>{t("minutes")}</span>
                    <strong>{appearance?.minutes ?? "—"}</strong>
                  </div>
                  <div>
                    <span>{t("subOut")}</span>
                    <strong>{appearance?.subbed_off_minute !== null && appearance?.subbed_off_minute !== undefined ? `${appearance.subbed_off_minute}'` : "—"}</strong>
                  </div>
                </div>
                <div className={styles.appearanceHighlights}>
                  <div>
                    <span>{t("scored")}</span>
                    <strong>{benScored ? t("yes") : t("no")}</strong>
                  </div>
                  <div>
                    <span>{t("assisted")}</span>
                    <strong>{benAssisted ? t("yes") : t("no")}</strong>
                  </div>
                  <div>
                    <span>{t("rating")}</span>
                    <strong>{benMatchRating !== null ? `${benMatchRating.toFixed(1)}/10` : "—"}</strong>
                  </div>
                </div>
              </div>
            </section>
          )}

          {recentFormMatches.length > 0 && (
            <section className={styles.panel}>
              <div className={styles.cardHeader}>
                <h2 className={styles.panelHeading}>{t("recentForm")}</h2>
              </div>
              <ul className={styles.recentFormList}>
                {recentFormMatches.map((match: MatchRecord) => (
                  <li key={match.id}>
                    <Link className={styles.inlineMatchLink} href={languagePaths.match(match.slug)}>
                      {match.home} {scoreLabel(match) || "vs"} {match.away}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {showRecentMatch && (
            <ShareWidget
              language={initialLanguage}
              homeTeam={teamName(lastFixture, "home")}
              awayTeam={teamName(lastFixture, "away")}
              homeScore={String(latestHomeScore ?? "—")}
              awayScore={String(latestAwayScore ?? "—")}
              appearance={{
                played: latestPlayed,
                started: appearance?.started === true,
                summary: appearance?.summary ?? latestStatus?.summary ?? null,
                minutes: appearance?.minutes ?? null,
                subbedOnMinute: appearance?.subbed_on_minute ?? null,
                subbedOffMinute: appearance?.subbed_off_minute ?? null
              }}
              siteUrl={benShareSiteUrl}
              facebookShareUrl={facebookShareUrl}
            />
          )}

          {next && (
            <section className={styles.panel + " " + styles.nextMatchPanel}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.panelHeading}>{t("upcomingFixture")}</h2>
                  <div className={styles.cardDetail}>
                    {nextDate
                      ? (initialLanguage === "es-cl"
                        ? `${formatDate(nextDate, initialLanguage)} · ${formatUKTime(next, initialLanguage)} ${t("unitedKingdomShort")} · ${formatChileTime(next, initialLanguage)} ${t("chile")}`
                        : `${formatDate(nextDate, initialLanguage)} · ${formatUKTime(next, initialLanguage)} ${t("ukTime")} · ${formatChileTime(next, initialLanguage)} ${t("chile")}`)
                      : t("dateKickoffToConfirm")}
                  </div>
                </div>
              </div>

<div className={styles.scoreline + " " + styles.prominentTeams}>
                <div className={styles.team}>
                  
                  <strong>{teamName(next, "home")}</strong>
                </div>
                <strong className={styles.score}>{initialLanguage === "es-cl" ? "–" : "VS"}</strong>
                <div className={styles.teamRight}>
                  <strong>{teamName(next, "away")}</strong>
                  
                </div>
              </div>

              {hasComplete1X2(nextFixtureOdds?.oneXTwo) && (
                <div className={styles.oddsWrap}>
                  <div className={styles.oddsGrid}>
                    <OddsButton label={t("oddsHome")} price={formatOddsPrice(nextFixtureOdds?.oneXTwo?.home)} />
                    <OddsButton label={t("oddsDraw")} price={formatOddsPrice(nextFixtureOdds?.oneXTwo?.draw)} />
                    <OddsButton label={t("oddsAway")} price={formatOddsPrice(nextFixtureOdds?.oneXTwo?.away)} />
                  </div>
                </div>
              )}

              <SelectionStatusCard
                key={`${nextFixtureId ?? "none"}-${nextDate ?? "none"}`}
                fixtureId={nextFixtureId}
                kickoff={nextDate}
                initialStatus={nextStatus}
                selectionWindowActive={selectionWindowActive}
                fixture={next}
                playerId={Number(data.player_id)}
                playerName={String(data.player_name ?? "Ben Brereton Díaz")}
              />

              {(hasAnyBTTS(nextFixtureOdds?.btts) || hasAnyAsianHandicap(nextFixtureOdds?.asianHandicap)) && (
                <div className={styles.nextMatchExtraOdds}>
                  {hasAnyBTTS(nextFixtureOdds?.btts) && (
                    <div className={styles.nextMatchExtraMarket}>
                      <div className={styles.oddsLabel}>{t("marketBTTS")}</div>
                      <div className={styles.oddsGrid}>
                        {numericPrice(nextFixtureOdds?.btts?.yes) !== null && (
                          <OddsButton label={t("oddsYes")} price={formatOddsPrice(nextFixtureOdds?.btts?.yes)} />
                        )}
                        {numericPrice(nextFixtureOdds?.btts?.no) !== null && (
                          <OddsButton label={t("oddsNo")} price={formatOddsPrice(nextFixtureOdds?.btts?.no)} />
                        )}
                      </div>
                    </div>
                  )}


                  {hasAnyAsianHandicap(nextFixtureOdds?.asianHandicap) && (
                    <div className={styles.nextMatchExtraMarket}>
                      <div className={styles.oddsLabel}>{t("marketAsianHandicap")}</div>
                      <div className={styles.oddsGrid}>
                        {numericPrice(nextFixtureOdds?.asianHandicap?.home) !== null && (
                          <OddsButton
                            label={formatAsianHandicapLabel("home", nextFixtureOdds?.asianHandicap, initialLanguage)}
                            price={formatOddsPrice(nextFixtureOdds?.asianHandicap?.home)}
                          />
                        )}
                        {numericPrice(nextFixtureOdds?.asianHandicap?.away) !== null && (
                          <OddsButton
                            label={formatAsianHandicapLabel("away", nextFixtureOdds?.asianHandicap, initialLanguage)}
                            price={formatOddsPrice(nextFixtureOdds?.asianHandicap?.away)}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(hasAnyOverUnder25(nextFixtureOdds?.overUnder25) || hasAnyDrawNoBet(nextFixtureOdds?.drawNoBet)) && (
                <div className={styles.nextMatchExtraOdds}>
                  {hasAnyOverUnder25(nextFixtureOdds?.overUnder25) && (
                    <div className={styles.nextMatchExtraMarket}>
                      <div className={styles.oddsLabel}>{t("marketOverUnder25")}</div>
                      <div className={styles.oddsGrid}>
                        {numericPrice(nextFixtureOdds?.overUnder25?.over) !== null && (
                          <OddsButton label={t("oddsOver")} price={formatOddsPrice(nextFixtureOdds?.overUnder25?.over)} />
                        )}
                        {numericPrice(nextFixtureOdds?.overUnder25?.under) !== null && (
                          <OddsButton label={t("oddsUnder")} price={formatOddsPrice(nextFixtureOdds?.overUnder25?.under)} />
                        )}
                      </div>
                    </div>
                  )}


                  {hasAnyDrawNoBet(nextFixtureOdds?.drawNoBet) && (
                    <div className={styles.nextMatchExtraMarket}>
                      <div className={styles.oddsLabel}>{t("marketDrawNoBet")}</div>
                      <div className={styles.oddsGrid}>
                        {numericPrice(nextFixtureOdds?.drawNoBet?.home) !== null && (
                          <OddsButton label={t("oddsHome")} price={formatOddsPrice(nextFixtureOdds?.drawNoBet?.home)} />
                        )}
                        {numericPrice(nextFixtureOdds?.drawNoBet?.away) !== null && (
                          <OddsButton label={t("oddsAway")} price={formatOddsPrice(nextFixtureOdds?.drawNoBet?.away)} />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {BEN_AFFILIATE_URL ? (
                <a
                  className={styles.benAffiliateLink}
                  href={BEN_AFFILIATE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("betOnNextMatch")}
                </a>
              ) : null}
            </section>
          )}

          {!next && !liveFixture && (
            <section className={styles.panel}>
              <h2 className={styles.panelHeading}>{t("upcomingFixture")}</h2>
              <p className={styles.sectionIntro}>{t("noUpcomingFixture")}</p>
            </section>
          )}

          <section className={`${styles.panel} ${styles.upcomingFixturesPanel}`}>
            <div className={styles.sectionTop}>
              <h2>{t("upcomingMatches")}</h2>
            </div>

            <div className={styles.fixtureGroup}>
              <div className={styles.groupTitle}><span className={styles.groupDot} /> {t("clubFixtures")}</div>
              {clubUpcomingFixtures.length > 0 ? (
                clubUpcomingFixtures.map((fixture: any) => {
                  const date = dateValue(fixture);
                  const competition = fixtureCompetitionName(fixture) ||
                    competitionNamesByLeagueId.get(Number(fixture?.league_id ?? fixture?.league?.id)) ||
                    "";
                  const odds = fixtureOddsById.get(Number(fixture?.id ?? fixture?.event_id));
                  return (
                    <div className={`${styles.fixtureItem} ${
                      hasComplete1X2(odds?.oneXTwo) || hasAnyBTTS(odds?.btts)
                        ? styles.fixtureItemWithOdds
                        : ""
                    }`} key={fixture.id ?? fixture.event_id}>
                      <div className={styles.fixtureDate}>
                        <span className={styles.fixtureDateLabel}>{date ? formatDate(date, initialLanguage) : ""}</span>
                        {date ? <span className={styles.fixtureKickoff}>{formatDisplayKickoff(fixture, initialLanguage)} {t("ukTime")}</span> : null}
                        {competition ? <span className={styles.fixtureCompetition}>{competition}</span> : null}
                      </div>
                      <div className={styles.fixtureTeams}>
                        <strong>{teamName(fixture, "home")}</strong>
                        <span>{initialLanguage === "es-cl" ? "–" : "vs"}</span>
                        <strong>{teamName(fixture, "away")}</strong>
                        
                      </div>
                      {(hasComplete1X2(odds?.oneXTwo) || hasAnyBTTS(odds?.btts)) ? (
                        <div className={styles.miniOddsWrap}>
                          {hasComplete1X2(odds?.oneXTwo) ? (
                            <div className={styles.miniOdds}>
                              <span className={styles.miniOddsMarket}>1X2</span>
                              <MiniOddsLink compact label="1X2 home" price={formatOddsPrice(odds.oneXTwo.home)} />
                              <MiniOddsLink compact label="1X2 draw" price={formatOddsPrice(odds.oneXTwo.draw)} />
                              <MiniOddsLink compact label="1X2 away" price={formatOddsPrice(odds.oneXTwo.away)} />
                            </div>
                          ) : null}
                          {hasAnyBTTS(odds?.btts) ? (
                            <div className={styles.miniOdds}>
                              <span className={styles.miniOddsMarket}>BTTS</span>
                              {numericPrice(odds?.btts?.yes) !== null ? (
                                <>
                                  <span className={styles.miniOddsOutcomeYes}>Y</span>
                                  <MiniOddsLink compact label="BTTS Y" price={formatOddsPrice(odds.btts.yes)} />
                                </>
                              ) : null}
                              
                              {numericPrice(odds?.btts?.no) !== null ? (
                                <>
                                  <span className={styles.miniOddsOutcomeNo}>N</span>
                                  <MiniOddsLink compact label="BTTS N" price={formatOddsPrice(odds.btts.no)} />
                                </>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })
              ) : (
                <p className={styles.emptyFixtures}>{t("noUpcomingClubFixtures")}</p>
              )}
            </div>

            <div className={styles.fixtureGroup}>
              <div className={styles.groupTitle}><span className={styles.groupDotCountry} /> {t("nationalTeamFixtures")}</div>
              {nationalUpcomingFixtures.length > 0 ? (
                nationalUpcomingFixtures.map((fixture: any) => {
                  const date = dateValue(fixture);
                  const competition = fixtureCompetitionName(fixture) ||
                    competitionNamesByLeagueId.get(Number(fixture?.league_id ?? fixture?.league?.id)) ||
                    "";
                  const odds = fixtureOddsById.get(Number(fixture?.id ?? fixture?.event_id));
                  return (
                    <div className={`${styles.fixtureItem} ${
                      hasComplete1X2(odds?.oneXTwo) || hasAnyBTTS(odds?.btts)
                        ? styles.fixtureItemWithOdds
                        : ""
                    }`} key={fixture.id ?? fixture.event_id}>
                      <div className={styles.fixtureDate}>
                        <span className={styles.fixtureDateLabel}>{date ? formatDate(date, initialLanguage) : ""}</span>
                        {date ? <span className={styles.fixtureKickoff}>{formatChileTime(fixture, initialLanguage)} {t("chile")}</span> : null}
                        {competition ? <span className={styles.fixtureCompetition}>{competition}</span> : null}
                      </div>
                      <div className={styles.fixtureTeams}>
                        <strong>{teamName(fixture, "home")}</strong>
                        <span>{initialLanguage === "es-cl" ? "–" : "vs"}</span>
                        <strong>{teamName(fixture, "away")}</strong>
                        
                      </div>
                      {(hasComplete1X2(odds?.oneXTwo) || hasAnyBTTS(odds?.btts)) ? (
                        <div className={styles.miniOddsWrap}>
                          {hasComplete1X2(odds?.oneXTwo) ? (
                            <div className={styles.miniOdds}>
                              <span className={styles.miniOddsMarket}>1X2</span>
                              <MiniOddsLink compact label="1X2 home" price={formatOddsPrice(odds.oneXTwo.home)} />
                              <MiniOddsLink compact label="1X2 draw" price={formatOddsPrice(odds.oneXTwo.draw)} />
                              <MiniOddsLink compact label="1X2 away" price={formatOddsPrice(odds.oneXTwo.away)} />
                            </div>
                          ) : null}
                          {hasAnyBTTS(odds?.btts) ? (
                            <div className={styles.miniOdds}>
                              <span className={styles.miniOddsMarket}>BTTS</span>
                              {numericPrice(odds?.btts?.yes) !== null ? (
                                <>
                                  <span className={styles.miniOddsOutcomeYes}>Y</span>
                                  <MiniOddsLink compact label="BTTS Y" price={formatOddsPrice(odds.btts.yes)} />
                                </>
                              ) : null}
                              
                              {numericPrice(odds?.btts?.no) !== null ? (
                                <>
                                  <span className={styles.miniOddsOutcomeNo}>N</span>
                                  <MiniOddsLink compact label="BTTS N" price={formatOddsPrice(odds.btts.no)} />
                                </>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })
              ) : (
                <p className={styles.emptyFixtures}>{t("noUpcomingNationalFixtures")}</p>
              )}
            </div>

            {otherUpcomingFixtures.length > 0 && (
              <div className={styles.fixtureGroup}>
                <div className={styles.groupTitle}><span className={styles.groupDotCountry} /> {t("otherFixtures")}</div>
                {otherUpcomingFixtures.map((fixture: any) => {
                  const date = dateValue(fixture);
                  const competition = fixtureCompetitionName(fixture) ||
                    competitionNamesByLeagueId.get(Number(fixture?.league_id ?? fixture?.league?.id)) ||
                    "";
                  const odds = fixtureOddsById.get(Number(fixture?.id ?? fixture?.event_id));
                  return (
                    <div className={`${styles.fixtureItem} ${
                      hasComplete1X2(odds?.oneXTwo) || hasAnyBTTS(odds?.btts)
                        ? styles.fixtureItemWithOdds
                        : ""
                    }`} key={fixture.id ?? fixture.event_id}>
                      <div className={styles.fixtureDate}>
                        <span className={styles.fixtureDateLabel}>{date ? formatDate(date, initialLanguage) : ""}</span>
                      </div>
                      <div className={styles.fixtureTeams}>
                        <strong>{teamName(fixture, "home")}</strong>
                        <span>{initialLanguage === "es-cl" ? "–" : "vs"}</span>
                        <strong>{teamName(fixture, "away")}</strong>
                      </div>
                      {(hasComplete1X2(odds?.oneXTwo) || hasAnyBTTS(odds?.btts)) ? (
                        <div className={styles.miniOddsWrap}>
                          {hasComplete1X2(odds?.oneXTwo) ? (
                            <div className={styles.miniOdds}>
                              <span className={styles.miniOddsMarket}>1X2</span>
                              <MiniOddsLink compact label="1X2 home" price={formatOddsPrice(odds.oneXTwo.home)} />
                              <MiniOddsLink compact label="1X2 draw" price={formatOddsPrice(odds.oneXTwo.draw)} />
                              <MiniOddsLink compact label="1X2 away" price={formatOddsPrice(odds.oneXTwo.away)} />
                            </div>
                          ) : null}
                          {hasAnyBTTS(odds?.btts) ? (
                            <div className={styles.miniOdds}>
                              <span className={styles.miniOddsMarket}>BTTS</span>
                              {numericPrice(odds?.btts?.yes) !== null ? (
                                <>
                                  <span className={styles.miniOddsOutcomeYes}>Y</span>
                                  <MiniOddsLink compact label="BTTS Y" price={formatOddsPrice(odds.btts.yes)} />
                                </>
                              ) : null}
                              
                              {numericPrice(odds?.btts?.no) !== null ? (
                                <>
                                  <span className={styles.miniOddsOutcomeNo}>N</span>
                                  <MiniOddsLink compact label="BTTS N" price={formatOddsPrice(odds.btts.no)} />
                                </>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}

          </section>

          <section className={styles.bioPanel}>
            <h2>{t("aboutBen")}</h2>
            <div className={styles.bioContent}>
              <Image
                className={styles.bioImage}
                src="/ben-bio.jpg"
                alt="Ben Brereton Díaz"
                width={170}
                height={170}
              />
              <div className={styles.bioText}>
                <p>{t("bio1")}</p>
                <p>{t("bio2")}</p>
                <p>{t("bio3")}</p>
                <p>{t("bio4")}</p>
                <p>{t("bio5")}</p>
                <p>{t("bio6")}</p>
              </div>
            </div>
          </section>
          <SiteFooter language={initialLanguage} />
        </div>
      </div>
    </main>
    </LanguageProvider>
  );
}
