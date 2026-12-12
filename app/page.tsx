import Image from "next/image";
import { LanguageProvider, LanguageToggle, Trans } from "./language";
import SelectionStatusCard from "./selection-status-card";
import styles from "./mockup/mockup.module.css";
import { groupUpcomingFixtures } from "../lib/upcoming-fixture-groups";
import { getLeagueById } from "../lib/bsd";
import type { Metadata } from "next";

const ODDS_AFFILIATE_URL: string | null = null; // Add Ben's own affiliate URL here when available.
const BEN_CURRENT_MATCH_AFFILIATE_URL: string | null = null; // Populate only after Ben's affiliate URL is provided.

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


export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  alternates: {
    canonical: "/"
  },
  title: "Did Ben Brereton Díaz Play?",
  description:
    "Did Ben Brereton Díaz play in his last match for club or country? Find out whether Big Ben started, was on the bench, scored or assisted in his latest game.",
  openGraph: {
    title: "Did Ben Brereton Díaz Play?",
    description:
      "Did Ben Brereton Díaz play in his last match for club or country? Find out whether Big Ben started, was on the bench, scored or assisted in his latest game.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Did Ben Brereton Díaz Play?",
    description:
      "Did Ben Brereton Díaz play in his last match for club or country? Find out whether Big Ben started, was on the bench, scored or assisted in his latest game.",
  },
};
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
  value: any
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
    "en-GB",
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
  value: any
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
    "en-GB",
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
  value: any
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
    "en-GB",
    {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone:
        "America/Santiago"
    }
  ).format(parsed);
}

function fixtureTimes(
  fixture: any,
  className = "times"
) {
  const date =
    dateValue(fixture);

  if (!date) return null;

  return (
    <div className={className}>
      <span>
        {formatUKTime(
          fixture
        )}{" "}
        (UK Time)
      </span>

      <span>
        {formatChileTime(
          fixture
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
    .filter(
      (fixture) =>
        fixtureTimestamp(
          fixture
        ) > 0
    )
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

function normaliseToken(value: any): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function numericPrice(value: any): number | null {
  const number = Number(value);

  return Number.isFinite(number) && number > 0
    ? number
    : null;
}

function formatOddsPrice(value: any): string {
  const price = numericPrice(value);

  return price !== null
    ? price.toFixed(2)
    : "—";
}

function priceFromNode(node: any): number | null {
  if (!node || typeof node !== "object") {
    return null;
  }

  const candidates = [
    node.price,
    node.decimal_odds,
    node.odds,
    node.value,
    node.current_price,
    node.current_odds
  ];

  for (const candidate of candidates) {
    const price = numericPrice(candidate);

    if (price !== null) {
      return price;
    }
  }

  return null;
}

function marketIs1X2(market: any): boolean {
  const values = [
    market?.market,
    market?.market_kind,
    market?.market_family,
    market?.market_name,
    market?.name,
    market?.kind,
    market?.type
  ].map(normaliseToken);

  return values.some(
    (value) =>
      value === "1x2" ||
      value === "winner" ||
      value === "matchwinner"
  );
}

function consensusBookmaker(
  payload: any,
  nestedBookmakers?: any[]
) {
  const books = Array.isArray(
    nestedBookmakers
  )
    ? nestedBookmakers
    : Array.isArray(payload?.bookmakers)
      ? payload.bookmakers
      : [];

  return (
    books.find(
      (bookmaker: any) =>
        normaliseToken(
          bookmaker?.bookmaker_slug ??
          bookmaker?.slug ??
          bookmaker?.bookmaker ??
          bookmaker?.name
        ) === "consensus"
    ) ?? null
  );
}

function oddsFromSelectionRows(
  rows: any[]
) {
  const result = {
    home: null as number | null,
    draw: null as number | null,
    away: null as number | null
  };

  for (const row of rows) {
    const outcome =
      normaliseToken(
        row?.outcome ??
        row?.selection ??
        row?.label ??
        row?.name
      );

    const price =
      priceFromNode(row) ??
      numericPrice(row?.decimal_odds);

    if (outcome === "home" || outcome === "1") {
      result.home ??= price;
    }

    if (outcome === "draw" || outcome === "x") {
      result.draw ??= price;
    }

    if (outcome === "away" || outcome === "2") {
      result.away ??= price;
    }
  }

  return result;
}

function getConsensus1X2(
  payload: any
) {
  const summary = payload?.odds;

  const summaryResult = {
    home: numericPrice(
      summary?.home_win ??
      summary?.match_winner?.home
    ),
    draw: numericPrice(
      summary?.draw ??
      summary?.match_winner?.draw
    ),
    away: numericPrice(
      summary?.away_win ??
      summary?.match_winner?.away
    )
  };

  if (
    summaryResult.home !== null ||
    summaryResult.draw !== null ||
    summaryResult.away !== null
  ) {
    return summaryResult;
  }

  const rootBookmaker =
    consensusBookmaker(payload);

  if (rootBookmaker) {
    const rootResult = {
      home:
        numericPrice(
          rootBookmaker?.odds_home ??
          rootBookmaker?.home ??
          rootBookmaker?.odds_1
        ),
      draw:
        numericPrice(
          rootBookmaker?.odds_draw ??
          rootBookmaker?.draw ??
          rootBookmaker?.odds_x
        ),
      away:
        numericPrice(
          rootBookmaker?.odds_away ??
          rootBookmaker?.away ??
          rootBookmaker?.odds_2
        )
    };

    if (
      rootResult.home !== null ||
      rootResult.draw !== null ||
      rootResult.away !== null
    ) {
      return rootResult;
    }
  }

  const directRows = Array.isArray(
    payload?.results
  )
    ? payload.results.filter(
        (row: any) =>
          normaliseToken(
            row?.bookmaker_slug ??
            row?.bookmaker
          ) === "consensus" &&
          normaliseToken(
            row?.market
          ) === "1x2"
      )
    : [];

  const fromRows =
    oddsFromSelectionRows(
      directRows
    );

  if (
    fromRows.home !== null ||
    fromRows.draw !== null ||
    fromRows.away !== null
  ) {
    return fromRows;
  }

  const markets =
    Array.isArray(payload?.markets)
      ? payload.markets
      : [];

  for (const market of markets) {
    if (
      !marketIs1X2(market)
    ) {
      continue;
    }

    const book =
      consensusBookmaker(
        payload,
        market?.bookmakers
      );

    if (!book) {
      continue;
    }

    const direct = {
      home:
        numericPrice(
          book?.odds_home ??
          book?.home ??
          book?.odds_1
        ),
      draw:
        numericPrice(
          book?.odds_draw ??
          book?.draw ??
          book?.odds_x
        ),
      away:
        numericPrice(
          book?.odds_away ??
          book?.away ??
          book?.odds_2
        )
    };

    const prices =
      book?.prices;

    if (
      prices &&
      typeof prices === "object"
    ) {
      direct.home ??=
        priceFromNode(
          prices.HOME ??
          prices.home ??
          prices["1"]
        );

      direct.draw ??=
        priceFromNode(
          prices.DRAW ??
          prices.draw ??
          prices["X"] ??
          prices["x"]
        );

      direct.away ??=
        priceFromNode(
          prices.AWAY ??
          prices.away ??
          prices["2"]
        );
    }

    if (
      direct.home !== null ||
      direct.draw !== null ||
      direct.away !== null
    ) {
      return direct;
    }

    const fromSelections =
      oddsFromSelectionRows(
        Array.isArray(
          book?.selections
        )
          ? book.selections
          : []
      );

    if (
      fromSelections.home !== null ||
      fromSelections.draw !== null ||
      fromSelections.away !== null
    ) {
      return fromSelections;
    }
  }

  return {
    home: null,
    draw: null,
    away: null
  };
}

function hasComplete1X2(
  odds: any
): boolean {
  return (
    numericPrice(odds?.home) !== null &&
    numericPrice(odds?.draw) !== null &&
    numericPrice(odds?.away) !== null
  );
}

function getConsensusBothTeamsToScore(payload: any) {
  const summary = payload?.odds;
  return {
    yes: numericPrice(summary?.btts_yes),
    no: numericPrice(summary?.btts_no)
  };
}

function hasAnyBTTS(odds: any): boolean {
  return (
    numericPrice(odds?.yes) !== null ||
    numericPrice(odds?.no) !== null
  );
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
  const fixtureId =
    Number(fixture?.id);

  const apiKey =
    process.env.BSD_API_KEY;

  if (
    !Number.isFinite(fixtureId) ||
    fixtureId <= 0 ||
    !apiKey
  ) {
    return null;
  }

  try {
    const headers = {
      Authorization: `Token ${apiKey}`
    };

    const summaryResponse =
      await fetch(
        `https://sports.bzzoiro.com/api/v2/events/${fixtureId}/odds/`,
        {
          headers,
          cache: "force-cache",
          next: {
            revalidate: 60,
            tags: [`odds-${fixtureId}`]
          }
        }
      );

    if (!summaryResponse.ok) {
      console.error(
        "Consensus odds summary request failed:",
        summaryResponse.status
      );
      return null;
    }

    const summaryPayload =
      await summaryResponse.json();

    return {
      fixtureId,
      oneXTwo:
        getConsensus1X2(
          summaryPayload
        ),
      btts: getConsensusBothTeamsToScore(summaryPayload),
      updatedAt:
        summaryPayload?.last_update_at ??
        summaryPayload?.updated_at ??
        null
    };
  } catch (error) {
    console.error(
      "Consensus odds request failed:",
      error
    );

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

export default async function Home() {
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
      <main className="page">
        <h1 className="main-heading">
          DID{" "}
          <span className="ben-name">
            BEN
          </span>{" "}
          PLAY?
        </h1>

        <div className="error-card">
          Data unavailable.
        </div>
      </main>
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

  const nextFixtures =
    sortUpcomingFixtures(
      storedFixtures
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
      started: "Ben started the match and is still playing",
      subbed_on: "Ben came on as a substitute",
      subbed_off: "Ben was substituted off",
      sent_off: "Ben was sent off",
      not_playing: "Ben is not playing",
      unknown: "Ben's playing status is unconfirmed"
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
    formatDate(liveDate),
    Number.isFinite(liveMinute) && liveMinute > 0 ? `${liveMinute}'` : null,
    String(liveFixture?.status ?? liveFixture?.time?.status ?? "LIVE")
      .trim()
      .toUpperCase()
      .replace(/_/g, " ")
      .replace(/^HALFTIME$/, "HALF TIME")
      .replace(/^FULLTIME$/, "FULL TIME")
  ].filter(Boolean).join(" · ");
  const liveStatusTone =
    liveCurrentStatus === "sent_off"
      ? styles.statusRed
      : liveCurrentStatus === "subbed_off" || liveCurrentStatus === "not_playing"
        ? styles.statusAmber
        : styles.statusGreen;

  return (
    <LanguageProvider>
    <main className={styles.root}>
      <div className={styles.shell}>
        <header className={styles.siteHeader}>
          <h1 className={styles.brandTitle}>DID <span>BEN</span> PLAY?</h1>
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
              {latestPlayed ? "YES" : "NO"}
            </div>
          </div>
        </header>

        <div className={styles.pageSections}>
{liveFixture && (
            <section className={styles.livePanel}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.panelHeading}><Trans id="currentlyPlaying" /></h2>
                  <div className={styles.cardDetail}>{liveDetail || "Live match updates"}</div>
                </div>
                <span className={awaitingFullTimeResult ? styles.awaitingFullTimeBadge : styles.liveBadge}>
                  {awaitingFullTimeResult ? <Trans id="awaitingFullTime" /> : "LIVE"}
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
                  alt={liveCurrentStatus === "started" ? "Happy Ben" : "Disappointed Ben"}
                  width={42}
                  height={42}
                />
                <span>{livePlayerStatusText}</span>
              </div>

              <div className={styles.eventList}>
                {liveEvents.goals.map((goal: any, index: number) => (
                  <div className={styles.eventRow} key={`goal-${index}`}>
                    <span>{formatMinute(goal.minute)}</span>
                    <strong>Goal · {goal.player_name || "Unknown player"}{goal.is_home === true ? ` · ${teamName(liveFixture, "home")}` : goal.is_home === false ? ` · ${teamName(liveFixture, "away")}` : ""}</strong>
                    <b>{goal.is_home === true ? "HOME" : goal.is_home === false ? "AWAY" : ""}</b>
                  </div>
                ))}
                {liveEvents.redCards.map((card: any, index: number) => (
                  <div className={styles.eventRow} key={`red-${index}`}>
                    <span>{formatMinute(card.minute)}</span>
                    <strong>Red card · {card.player_name || "Unknown player"}</strong>
                    <b>RED</b>
                  </div>
                ))}
                {liveEvents.goals.length === 0 && liveEvents.redCards.length === 0 && (
                  <div className={styles.eventRow}>
                    <span>—</span>
                    <strong>No goals or red cards recorded yet.</strong>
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
                  Bet on Ben&apos;s current match
                </a>
              ) : null}
            </section>
          )}

          {showRecentMatch && (
            <section className={styles.panel}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.panelHeading}><Trans id="lastCompletedMatch" /></h2>
                  <div className={styles.cardDetail}>
                    {latestDate ? formatDate(latestDate) : "Date unavailable"}
                  </div>
                </div>
              </div>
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

              <div className={styles.matchDetails}>
                <div className={styles.matchDetailCard}>
                  <div className={styles.matchDetailHeading}><Trans id="goalscorers" /></div>
                  <div className={styles.matchDetailSide}>
                    <span>{teamName(lastFixture, "home")}</span>
                    <strong>{homeGoals.length > 0 ? homeGoals.map((goal: any) => formatGoal(goal)).join(" · ") : "None recorded"}</strong>
                  </div>
                  <div className={styles.matchDetailSide}>
                    <span>{teamName(lastFixture, "away")}</span>
                    <strong>{awayGoals.length > 0 ? awayGoals.map((goal: any) => formatGoal(goal)).join(" · ") : "None recorded"}</strong>
                  </div>
                </div>

                <div className={styles.matchDetailCard}>
                  <div className={styles.matchDetailHeading}><Trans id="assists" /></div>
                  <div className={styles.matchDetailSide}>
                    <span>{teamName(lastFixture, "home")}</span>
                    <strong>{homeAssists.length > 0 ? homeAssists.map((goal: any) => `${surname(goal.assist_name)} ${formatMinute(goal.minute)}`).join(" · ") : "None recorded"}</strong>
                  </div>
                  <div className={styles.matchDetailSide}>
                    <span>{teamName(lastFixture, "away")}</span>
                    <strong>{awayAssists.length > 0 ? awayAssists.map((goal: any) => `${surname(goal.assist_name)} ${formatMinute(goal.minute)}`).join(" · ") : "None recorded"}</strong>
                  </div>
                </div>

                <div className={styles.matchDetailCard}>
                  <div className={styles.matchDetailHeading}><Trans id="redCards" /></div>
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
                          <span>Team not identified</span>
                          <strong>{unassignedRedCards.map((card: any) => `${surname(card.player_name)} ${formatMinute(card.minute)}`).join(" · ")}</strong>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className={styles.matchDetailRedCardRow}>
                      <span>—</span>
                      <strong>None recorded</strong>
                    </div>
                  )}
                </div>
              </div>

              <div className={styles.appearanceBlock}>
                <div className={styles.sectionTop}>
                  <h3><Trans id="benLastMatchSummary" /></h3>
                </div>
                <div className={styles.appearanceGrid}>
                  <div>
                    <span><Trans id="started" /></span>
                    <strong>{appearance?.started === true ? "Yes" : "No"}</strong>
                  </div>
                  <div>
                    <span><Trans id="minutes" /></span>
                    <strong>{appearance?.minutes ?? "—"}</strong>
                  </div>
                  <div>
                    <span><Trans id="subbedOff" /></span>
                    <strong>{appearance?.subbed_off_minute !== null && appearance?.subbed_off_minute !== undefined ? `${appearance.subbed_off_minute}'` : "—"}</strong>
                  </div>
                </div>
                <div className={styles.appearanceHighlights}>
                  <div>
                    <span><Trans id="scored" /></span>
                    <strong>{benScored ? "Yes" : "No"}</strong>
                  </div>
                  <div>
                    <span><Trans id="assisted" /></span>
                    <strong>{benAssisted ? "Yes" : "No"}</strong>
                  </div>
                </div>
              </div>
            </section>
          )}

          {next && (
            <section className={styles.panel + " " + styles.nextMatchPanel}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.panelHeading}><Trans id="nextMatch" /></h2>
                  <div className={styles.cardDetail}>
                    {nextDate
                      ? `${formatDate(nextDate)} · ${formatUKTime(next)} UK · ${formatChileTime(next)} Chile`
                      : "Date and kick-off time to be confirmed"}
                  </div>
                </div>
              </div>

<div className={styles.scoreline + " " + styles.prominentTeams}>
                <div className={styles.team}>
                  
                  <strong>{teamName(next, "home")}</strong>
                </div>
                <strong className={styles.score}>VS</strong>
                <div className={styles.teamRight}>
                  <strong>{teamName(next, "away")}</strong>
                  
                </div>
              </div>

              {hasComplete1X2(nextFixtureOdds?.oneXTwo) && (
                <div className={styles.oddsWrap}>
                  <div className={styles.oddsGrid}>
                    <OddsButton label="HOME" price={formatOddsPrice(nextFixtureOdds?.oneXTwo?.home)} />
                    <OddsButton label="DRAW" price={formatOddsPrice(nextFixtureOdds?.oneXTwo?.draw)} />
                    <OddsButton label="AWAY" price={formatOddsPrice(nextFixtureOdds?.oneXTwo?.away)} />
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

              {process.env.NEXT_PUBLIC_BEN_AFFILIATE_URL ? (
                <a
                  className={styles.benAffiliateLink}
                  href={process.env.NEXT_PUBLIC_BEN_AFFILIATE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Bet on Ben&apos;s next match
                </a>
              ) : null}
            </section>
          )}

          {!next && !liveFixture && (
            <section className={styles.panel}>
              <h2 className={styles.panelHeading}>Next Match</h2>
              <p className={styles.sectionIntro}>No upcoming fixture found.</p>
            </section>
          )}

          <section className={styles.panel}>
            <div className={styles.sectionTop}>
              <h2><Trans id="upcomingMatches" /></h2>
            </div>

            <div className={styles.fixtureGroup}>
              <div className={styles.groupTitle}><span className={styles.groupDot} /> CLUB FIXTURES</div>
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
                        <span className={styles.fixtureDateLabel}>{date ? formatDate(date) : ""}</span>
                        {date ? <span className={styles.fixtureKickoff}>{formatUKTime(fixture)} UK</span> : null}
                        {competition ? <span className={styles.fixtureCompetition}>{competition}</span> : null}
                      </div>
                      <div className={styles.fixtureTeams}>
                        <strong>{teamName(fixture, "home")}</strong>
                        <span>vs</span>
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
                <p className={styles.emptyFixtures}>No upcoming club fixtures scheduled.</p>
              )}
            </div>

            <div className={styles.fixtureGroup}>
              <div className={styles.groupTitle}><span className={styles.groupDotCountry} /> NATIONAL TEAM FIXTURES</div>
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
                        <span className={styles.fixtureDateLabel}>{date ? formatDate(date) : ""}</span>
                        {date ? <span className={styles.fixtureKickoff}>{formatChileTime(fixture)} Chile</span> : null}
                        {competition ? <span className={styles.fixtureCompetition}>{competition}</span> : null}
                      </div>
                      <div className={styles.fixtureTeams}>
                        <strong>{teamName(fixture, "home")}</strong>
                        <span>vs</span>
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
                <p className={styles.emptyFixtures}>No upcoming national-team fixtures scheduled.</p>
              )}
            </div>

            {otherUpcomingFixtures.length > 0 && (
              <div className={styles.fixtureGroup}>
                <div className={styles.groupTitle}><span className={styles.groupDotCountry} /> OTHER FIXTURES</div>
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
                        <span className={styles.fixtureDateLabel}>{date ? formatDate(date) : ""}</span>
                      </div>
                      <div className={styles.fixtureTeams}>
                        <strong>{teamName(fixture, "home")}</strong>
                        <span>vs</span>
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
            <h2>About Ben Brereton Díaz</h2>
            <div className={styles.bioContent}>
              <Image
                className={styles.bioImage}
                src="/ben-bio.jpg"
                alt="Ben Brereton Díaz"
                width={170}
                height={170}
              />
              <div className={styles.bioText}>
                <p>Ben Brereton Díaz is a professional footballer. Born in Stoke, his father is an Englishman, but his mother is from Concepción in Chile.</p>
                <p>Originally in the Manchester United youth academy, Díaz later played junior football for Stoke, then Nottingham Forest. It was at the City Ground where he made his first-team debut, before transferring to Blackburn Rovers, where he scored 45 goals in 144 league games.</p>
                <p>An unsuccessful move to Villarreal followed, before Sheffield United gave Díaz an escape route on loan. He later moved to Southampton, after the Blades were relegated from the Premier League. But Díaz would soon play for them again, rejoining on loan in 2025.</p>
                <p>A season on loan at Derby County yielded seven league goals from 40 league appearances, before Díaz opted to join Sheffield United for a third loan spell in 2026.</p>
                <p>Born Benjamin Anthony Brereton, the talented attacker adopted his mother’s name in later life. He actually earned a combined 19 caps for the England Under-19 and Under-20 sides, before switching allegiance to La Roja in 2021.</p>
                <p>The inclusion of Díaz in the Chile national squad came about thanks to a group of <em>Football Manager</em> players. They noticed his dual nationality in the game and called for him to be selected. The social media campaign took off, and the rest is history.</p>
              </div>
            </div>
          </section>
          <footer className={`${styles.panel} ${styles.footer}`}>
            <div className={styles.footerLayout}>
              <div className={styles.footerCopy}>
                <div className={styles.footerFacebookMessage}>
                  <svg width="24" height="24" viewBox="0 0 448 512" aria-hidden="true" focusable="false">
                    <path fill="#1877F2" d="M400 32H48C21.5 32 0 53.5 0 80v352c0 26.5 21.5 48 48 48h137.3V327.7h-63V256h63v-54.6c0-62.1 37-96.5 93.7-96.5 27.1 0 55.5 4.8 55.5 4.8v61h-31.3c-30.8 0-40.4 19.1-40.4 38.7V256h68.8l-11 71.7h-57.8V480H400c26.5 0 48-21.5 48-48V80c0-26.5-21.5-48-48-48z"/>
                  </svg>
                  <span><Trans id="followFacebook" /></span>
                </div>
                <div className={styles.footerBottom}>
                  <p className={styles.footerResponsible}>
                    <strong><Trans id="responsibleBetting" /></strong>{" "}
                    <a href="https://www.didbenplay.com"><Trans id="visitSite" /></a>
                  </p>
                  <p className={styles.footerCopyright}>
                    Copyright © {new Date().getFullYear()} Did Ben Play. All rights reserved.
                  </p>
                </div>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </main>
    </LanguageProvider>
  );
}
