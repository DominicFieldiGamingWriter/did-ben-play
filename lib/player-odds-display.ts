export const PLAYER_ODDS_MARKET_ORDER = [
  "first_goalscorer",
  "anytime_goalscorer",
  "to_be_booked",
  "player_to_assist"
] as const;

export type PlayerOddsMarketKey = typeof PLAYER_ODDS_MARKET_ORDER[number];

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function numericPrice(value: unknown): number | null {
  const price = Number(value);
  return Number.isFinite(price) && price > 1 ? price : null;
}

function normaliseTeamToken(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function kickoffTimestamp(value: unknown): number | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function readStoredPlayerOddsPrice(
  playerOdds: unknown,
  market: PlayerOddsMarketKey
): number | null {
  const payload = asRecord(playerOdds);
  const markets = asRecord(payload?.markets);
  const entry = markets?.[market];
  if (typeof entry === "number" || typeof entry === "string") {
    return numericPrice(entry);
  }

  const marketRecord = asRecord(entry);
  return numericPrice(marketRecord?.price);
}

export function formatPlayerOddsPrice(
  price: number | null,
  unavailableLabel: string
): string {
  return price !== null ? price.toFixed(2) : unavailableLabel;
}

export function storedPlayerOddsApplyToNextMatch(
  playerOdds: unknown,
  nextMatchLabel: string | null,
  nextKickoff: string | null
): boolean {
  const payload = asRecord(playerOdds);
  if (!payload) return false;

  const storedKickoff = kickoffTimestamp(payload.commence_time);
  const fixtureKickoff = kickoffTimestamp(nextKickoff);
  if (
    storedKickoff !== null &&
    fixtureKickoff !== null &&
    Math.abs(storedKickoff - fixtureKickoff) <= 3 * 60 * 60 * 1000
  ) {
    return true;
  }

  const storedMatch = normaliseTeamToken(payload.match);
  const fixtureMatch = normaliseTeamToken(nextMatchLabel);
  if (!storedMatch || !fixtureMatch) return false;

  const storedTeams = storedMatch.split(" vs ").filter(Boolean);
  return storedTeams.length === 2 &&
    storedTeams.every(team => fixtureMatch.includes(team));
}

export function playerOddsPricesForNextMatch(
  playerOdds: unknown,
  nextMatchLabel: string | null,
  nextKickoff: string | null
): Record<PlayerOddsMarketKey, number | null> {
  const prices = {
    first_goalscorer: null,
    anytime_goalscorer: null,
    to_be_booked: null,
    player_to_assist: null
  } as Record<PlayerOddsMarketKey, number | null>;

  if (!storedPlayerOddsApplyToNextMatch(playerOdds, nextMatchLabel, nextKickoff)) {
    return prices;
  }

  for (const market of PLAYER_ODDS_MARKET_ORDER) {
    prices[market] = readStoredPlayerOddsPrice(playerOdds, market);
  }

  return prices;
}
