const BEN_SITE_URL = "https://www.didbenplay.com/";

const FINAL_STATUSES = new Set(["finished", "complete", "completed", "fulltime", "ft", "afterextratime", "aet", "afterpenalties", "ap"]);

type FixtureLike = Record<string, any> | null | undefined;

function fixtureId(fixture: FixtureLike): number {
  const id = Number(fixture?.id ?? fixture?.event_id);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

function fixtureStatus(fixture: FixtureLike): string {
  return String(fixture?.status ?? fixture?.time?.status ?? fixture?.event_status ?? "")
    .trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function fixtureKickoff(fixture: FixtureLike): string | null {
  const value = fixture?.kickoff_at ?? fixture?.fixture_kickoff ?? fixture?.time?.kickoff_at ??
    fixture?.time?.start_time ?? fixture?.kickoff ?? fixture?.event_date ?? fixture?.date ?? fixture?.start_time;
  return typeof value === "string" && Number.isFinite(Date.parse(value))
    ? new Date(value).toISOString()
    : null;
}

function isConfirmedFinalFixture(fixture: FixtureLike, expectedId?: number): boolean {
  const id = fixtureId(fixture);
  if (expectedId && id !== expectedId) return false;
  const homeValue = fixture?.home_score ?? fixture?.score?.home ?? fixture?.scores?.home ?? fixture?.home_team_score;
  const awayValue = fixture?.away_score ?? fixture?.score?.away ?? fixture?.scores?.away ?? fixture?.away_team_score;
  if (homeValue === null || homeValue === undefined || homeValue === "" ||
      awayValue === null || awayValue === undefined || awayValue === "") return false;
  const home = Number(homeValue);
  const away = Number(awayValue);
  return FINAL_STATUSES.has(fixtureStatus(fixture)) &&
    Number.isFinite(home) && home >= 0 && Number.isFinite(away) && away >= 0;
}

/**
 * Returns true only when a known previous result is replaced by a different
 * fixture instance which has a valid, confirmed final score.
 *
 * Requiring an existing fixture prevents an initial data load from back-posting
 * an old match when this feature is first enabled.
 */
export function shouldRetryFailedFacebookPost(
  status: unknown,
  savedTokenFingerprint: string | null | undefined,
  currentTokenFingerprint: string
): boolean {
  return status === "failed" && savedTokenFingerprint !== currentTokenFingerprint;
}

export function isNewConfirmedFixture(previousFixture: FixtureLike, nextFixture: FixtureLike): boolean {
  const nextId = fixtureId(nextFixture);
  const previousId = fixtureId(previousFixture);
  const nextKickoff = fixtureKickoff(nextFixture);

  if (!nextId || !previousId || !nextKickoff || !isConfirmedFinalFixture(nextFixture, nextId)) {
    return false;
  }

  if (nextId !== previousId) {
    return true;
  }

  const previousKickoff = fixtureKickoff(previousFixture);
  if (!previousKickoff) {
    return false;
  }

  return Math.abs(Date.parse(nextKickoff) - Date.parse(previousKickoff)) >= 60_000;
}

type OddsSource = "closing" | "opening" | "explicit_prematch";

function numericOdds(value: any): number | null {
  const number = Number(value);
  return Number.isFinite(number) && number > 1 ? number : null;
}

function timestamp(value: any): number | null {
  if (typeof value !== "string") return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normaliseOddsToken(value: any): string {
  return String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function consensusOddsRows(rows: any[]): any[] {
  return rows.filter((row) =>
    normaliseOddsToken(row?.market) === "1x2" &&
    normaliseOddsToken(row?.bookmaker_slug ?? row?.bookmaker ?? row?.bookmaker_name) === "consensus"
  );
}

/**
 * Uses historical closing 1X2 prices whose closing timestamp is no later than
 * kick-off. If closing prices are absent, it can use a timestamped opening
 * price, or a current price explicitly marked pre-match and observed before
 * kick-off. It never uses an in-play/current price observed after kick-off.
 */
export function getPreMatchFavourite(
  rows: any[],
  kickoffValue: string | null | undefined
): "home" | "away" | null {
  const kickoffMs = timestamp(kickoffValue);
  if (kickoffMs === null || !Array.isArray(rows)) return null;

  const sources: Record<OddsSource, { home: number | null; away: number | null }> = {
    closing: { home: null, away: null },
    explicit_prematch: { home: null, away: null },
    opening: { home: null, away: null }
  };

  for (const row of consensusOddsRows(rows)) {
    const outcome = normaliseOddsToken(row?.outcome ?? row?.selection ?? row?.name);
    if (outcome !== "home" && outcome !== "away") continue;

    const closingAt = timestamp(row?.closing_at);
    const closingPrice = numericOdds(row?.closing_decimal_odds);
    if (closingAt !== null && closingAt <= kickoffMs && closingPrice !== null) {
      sources.closing[outcome] ??= closingPrice;
    }

    const openingAt = timestamp(row?.opening_at);
    const openingPrice = numericOdds(row?.opening_decimal_odds);
    if (openingAt !== null && openingAt <= kickoffMs && openingPrice !== null) {
      sources.opening[outcome] ??= openingPrice;
    }

    const updatedAt = timestamp(row?.updated_at);
    const currentPrice = numericOdds(row?.decimal_odds);
    if (row?.is_live === false && updatedAt !== null && updatedAt <= kickoffMs && currentPrice !== null) {
      sources.explicit_prematch[outcome] ??= currentPrice;
    }
  }

  const selected = [sources.closing, sources.explicit_prematch, sources.opening]
    .find((prices) => prices.home !== null && prices.away !== null);

  if (!selected || selected.home === selected.away) return null;
  return selected.home! < selected.away! ? "home" : "away";
}

function teamName(fixture: Record<string, any>, side: "home" | "away"): string {
  const value = fixture?.[side]?.name ??
    fixture?.[side === "home" ? "home_team" : "away_team"]?.name ??
    fixture?.[side === "home" ? "home_team_name" : "away_team_name"];
  return typeof value === "string" && value.trim() ? value.trim() : (side === "home" ? "Home team" : "Away team");
}

function scoreValue(fixture: Record<string, any>, side: "home" | "away"): number {
  const value = side === "home"
    ? fixture?.home_score ?? fixture?.score?.home ?? fixture?.scores?.home ?? fixture?.home_team_score
    : fixture?.away_score ?? fixture?.score?.away ?? fixture?.scores?.away ?? fixture?.away_team_score;
  return Number(value);
}

type OddsOutcomeCopy = {
  english: string;
  spanish: string;
};

function oddsOutcomeLine(
  fixture: Record<string, any>,
  rows: any[]
): OddsOutcomeCopy | null {
  const kickoff = fixtureKickoff(fixture);
  const favourite = getPreMatchFavourite(rows, kickoff);
  const home = teamName(fixture, "home");
  const away = teamName(fixture, "away");
  const homeScore = scoreValue(fixture, "home");
  const awayScore = scoreValue(fixture, "away");

  if (!favourite) return null;

  const favouriteTeam = favourite === "home" ? home : away;
  const opponentTeam = favourite === "home" ? away : home;
  const favouriteWon = favourite === "home" ? homeScore > awayScore : awayScore > homeScore;

  if (homeScore === awayScore) {
    return {
      english: `${favouriteTeam} was the pre-match favourite, but didn't have enough to win. Find out whether or not Ben contributed to this draw.`,
      spanish: `${favouriteTeam} era el favorito antes del partido, pero no le alcanzó para ganar. Averigua si Ben aportó en este empate.`
    };
  }

  if (favouriteWon) {
    return {
      english: `${favouriteTeam} was the pre-match favourite and successfully delivered the goods. But did Ben feature, and how was his performance?`,
      spanish: `${favouriteTeam} era el favorito antes del partido y cumplió con las expectativas. Pero ¿jugó Ben y cómo fue su rendimiento?`
    };
  }

  return {
    english: `${favouriteTeam} was the pre-match favourite, but ${opponentTeam} managed to overcome the odds and win. But did Ben start, and did he play well?`,
    spanish: `${favouriteTeam} era el favorito antes del partido, pero ${opponentTeam} logró imponerse contra los pronósticos y ganar. ¿Fue Ben titular y jugó bien?`
  };
}

export function buildBenFacebookPost(
  fixture: Record<string, any>,
  oddsRows: any[] = [],
  playerName = "Ben Brereton Díaz"
): { message: string; link: string } {
  if (!isConfirmedFinalFixture(fixture)) {
    throw new Error("A confirmed final fixture with a valid score is required before publishing.");
  }

  const home = teamName(fixture, "home");
  const away = teamName(fixture, "away");
  const homeScore = scoreValue(fixture, "home");
  const awayScore = scoreValue(fixture, "away");
  const oddsCopy = oddsOutcomeLine(fixture, oddsRows);

  const messageParts = [
    `${home} ${homeScore}-${awayScore} ${away}`,
    `Did ${playerName} play in this game?\n¿Jugó Ben Brereton Díaz en este partido?`,
    "Visit www.didbenplay.com to see if he played and how he performed.\nVisita www.didbenplay.com para saber si jugó y cómo le fue.",
    oddsCopy ? `${oddsCopy.english}\n${oddsCopy.spanish}` : null
  ].filter((part): part is string => typeof part === "string" && part.length > 0);

  return {
    message: messageParts.join("\n\n"),
    link: BEN_SITE_URL
  };
}
