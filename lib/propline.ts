export const PROPLINE_BASE_URL = "https://api.prop-line.com/v1";

export const PROPLINE_PLAYER_PROP_MARKETS = [
  "first_goal_scorer",
  "anytime_goal_scorer",
  "player_cards",
  "player_assists"
] as const;

export const STORED_PLAYER_ODDS_MARKETS = [
  "first_goalscorer",
  "anytime_goalscorer",
  "to_be_booked",
  "player_to_assist"
] as const;

const MARKET_KEY_TO_STORED: Record<string, StoredPlayerOddsMarket> = {
  first_goal_scorer: "first_goalscorer",
  anytime_goal_scorer: "anytime_goalscorer",
  player_cards: "to_be_booked",
  player_assists: "player_to_assist"
};

const PRIMARY_SPORT_KEY = "soccer_championship";
const OPTIONAL_SPORT_KEYS = ["soccer_fa_cup", "soccer_england_efl_cup"] as const;
const SHEFFIELD_UNITED_NAMES = ["sheffield united", "sheffield utd", "sheff utd", "shu"];

export type StoredPlayerOddsMarket = typeof STORED_PLAYER_ODDS_MARKETS[number];

export type AggregatedPlayerOddsMarket = {
  price: number | null;
  bookmaker_count: number;
};

export type PlayerOddsPayload = {
  event_id: string;
  sport_key: string;
  match: string;
  commence_time: string | null;
  updated_at: string;
  markets: Record<StoredPlayerOddsMarket, AggregatedPlayerOddsMarket>;
};

type PropLineEvent = {
  id: string;
  sport_key: string;
  home_team: string;
  away_team: string;
  commence_time: string | null;
};

function asRecord(value: unknown): Record<string, any> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, any>
    : null;
}

function unwrapPayload(payload: unknown): unknown {
  const record = asRecord(payload);
  if (!record) return payload;
  if ("data" in record) return record.data;
  return payload;
}

function listFromPayload(payload: unknown): any[] {
  const unwrapped = unwrapPayload(payload);
  if (Array.isArray(unwrapped)) return unwrapped;
  const record = asRecord(unwrapped);
  if (!record) return [];
  if (Array.isArray(record.events)) return record.events;
  if (Array.isArray(record.results)) return record.results;
  if (Array.isArray(record.sports)) return record.sports;
  return [];
}

export function americanOddsToDecimal(price: unknown): number | null {
  const american = Number(price);
  if (!Number.isFinite(american) || american === 0) return null;

  const decimal = american >= 100
    ? 1 + american / 100
    : american <= -100
      ? 1 + 100 / Math.abs(american)
      : american;

  return Number.isFinite(decimal) && decimal > 1 ? decimal : null;
}

export function roundDecimalOdds(price: number): number {
  return Math.round(price * 100) / 100;
}

export function normalisePlayerName(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function isBenBreretonName(value: unknown): boolean {
  const name = normalisePlayerName(value);
  if (!name) return false;
  return name.includes("ben brereton") || /\bbrereton\b/.test(name);
}

function outcomePlayerCandidates(outcome: any): unknown[] {
  return [
    outcome?.description,
    outcome?.player,
    outcome?.player_name,
    outcome?.name
  ];
}

export function outcomeMatchesBen(outcome: any): boolean {
  return outcomePlayerCandidates(outcome).some(isBenBreretonName);
}

function outcomeNameToken(outcome: any): string {
  return String(outcome?.name ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9+]+/g, "");
}

function isNegativePropSide(outcome: any): boolean {
  const token = outcomeNameToken(outcome);
  return token === "no" ||
    token === "under" ||
    token.startsWith("under") ||
    token === "nottobebooked" ||
    token === "notbooked";
}

function isHigherMilestone(outcome: any): boolean {
  const raw = String(outcome?.name ?? "").trim();
  const match = /^(\d+)\+/.exec(raw);
  return Boolean(match && Number(match[1]) > 1);
}

function isPreferredAssistLine(outcome: any): boolean {
  const token = outcomeNameToken(outcome);
  if (token === "over") {
    const point = Number(outcome?.point);
    return !Number.isFinite(point) || point <= 0.5;
  }
  if (/^1\+/.test(String(outcome?.name ?? "").trim())) return true;
  return token === "yes" || isBenBreretonName(outcome?.name);
}

export function isPositiveBenPropOutcome(outcome: any, marketKey: string): boolean {
  if (!outcomeMatchesBen(outcome) || isNegativePropSide(outcome) || isHigherMilestone(outcome)) {
    return false;
  }

  if (marketKey === "player_assists") {
    return isPreferredAssistLine(outcome);
  }

  const token = outcomeNameToken(outcome);
  if (!token) return isBenBreretonName(outcome?.description) || isBenBreretonName(outcome?.name);
  if (token === "yes" || token === "over" || /^1\+/.test(String(outcome?.name ?? "").trim())) {
    return true;
  }

  return isBenBreretonName(outcome?.name);
}

function emptyMarkets(): Record<StoredPlayerOddsMarket, AggregatedPlayerOddsMarket> {
  return {
    first_goalscorer: { price: null, bookmaker_count: 0 },
    anytime_goalscorer: { price: null, bookmaker_count: 0 },
    to_be_booked: { price: null, bookmaker_count: 0 },
    player_to_assist: { price: null, bookmaker_count: 0 }
  };
}

function bookmakersFromOddsPayload(payload: unknown): any[] {
  const unwrapped = unwrapPayload(payload);
  const record = asRecord(unwrapped) ?? asRecord(payload);
  if (Array.isArray(record?.bookmakers)) return record.bookmakers;
  const nested = asRecord(record?.data);
  if (Array.isArray(nested?.bookmakers)) return nested.bookmakers;
  return [];
}

function collectBookmakerDecimalPrices(
  payload: unknown,
  marketKey: string
): number[] {
  const prices: number[] = [];

  for (const bookmaker of bookmakersFromOddsPayload(payload)) {
    const markets = Array.isArray(bookmaker?.markets) ? bookmaker.markets : [];
    const market = markets.find((entry: any) => String(entry?.key ?? "") === marketKey);
    const outcomes = Array.isArray(market?.outcomes) ? market.outcomes : [];
    const match = outcomes.find((outcome: any) => isPositiveBenPropOutcome(outcome, marketKey));
    if (!match) continue;

    const decimal = americanOddsToDecimal(match.price);
    if (decimal === null) continue;
    prices.push(decimal);
  }

  return prices;
}

export function aggregateDecimalOdds(prices: number[]): AggregatedPlayerOddsMarket {
  const valid = prices.filter(price => Number.isFinite(price) && price > 1);
  if (valid.length === 0) {
    return { price: null, bookmaker_count: 0 };
  }

  const average = valid.reduce((sum, price) => sum + price, 0) / valid.length;
  return {
    price: roundDecimalOdds(average),
    bookmaker_count: valid.length
  };
}

export function aggregateBenPlayerOdds(payload: unknown): Record<StoredPlayerOddsMarket, AggregatedPlayerOddsMarket> {
  const markets = emptyMarkets();

  for (const marketKey of PROPLINE_PLAYER_PROP_MARKETS) {
    const storedKey = MARKET_KEY_TO_STORED[marketKey];
    markets[storedKey] = aggregateDecimalOdds(
      collectBookmakerDecimalPrices(payload, marketKey)
    );
  }

  return markets;
}

export function hasAnyAggregatedPlayerOdds(
  markets: Record<StoredPlayerOddsMarket, AggregatedPlayerOddsMarket> | null | undefined
): boolean {
  if (!markets) return false;
  return STORED_PLAYER_ODDS_MARKETS.some(key => {
    const market = markets[key];
    return Number(market?.bookmaker_count) > 0 && Number(market?.price) > 1;
  });
}

function normaliseTeamName(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isSheffieldUnitedTeam(value: unknown): boolean {
  const name = normaliseTeamName(value);
  return SHEFFIELD_UNITED_NAMES.some(candidate => name === candidate || name.includes(candidate));
}

function eventTeamName(event: any, side: "home" | "away"): string {
  const candidates = [
    event?.[`${side}_team`],
    event?.[side],
    event?.[`${side}_team_name`],
    event?.teams?.[side]
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
    if (candidate && typeof candidate === "object" && typeof candidate.name === "string") {
      return candidate.name.trim();
    }
  }

  return "";
}

function parseEvent(event: any, fallbackSportKey: string): PropLineEvent | null {
  const id = String(event?.id ?? event?.event_id ?? "").trim();
  if (!id) return null;

  return {
    id,
    sport_key: String(event?.sport_key ?? fallbackSportKey),
    home_team: eventTeamName(event, "home"),
    away_team: eventTeamName(event, "away"),
    commence_time: typeof event?.commence_time === "string"
      ? event.commence_time
      : typeof event?.start_time === "string"
        ? event.start_time
        : null
  };
}

export function findNextSheffieldUnitedEvent(
  events: any[],
  sportKey: string,
  now = Date.now()
): PropLineEvent | null {
  const parsed = events
    .map(event => parseEvent(event, sportKey))
    .filter((event): event is PropLineEvent => Boolean(event))
    .filter(event =>
      isSheffieldUnitedTeam(event.home_team) || isSheffieldUnitedTeam(event.away_team)
    );

  const upcoming = parsed
    .filter(event => {
      const timestamp = event.commence_time ? Date.parse(event.commence_time) : NaN;
      return Number.isFinite(timestamp) && timestamp > now;
    })
    .sort((left, right) => Date.parse(String(left.commence_time)) - Date.parse(String(right.commence_time)));

  return upcoming[0] ?? parsed[0] ?? null;
}

function matchLabel(event: PropLineEvent): string {
  const home = event.home_team || "Unknown";
  const away = event.away_team || "Unknown";
  return `${home} vs ${away}`;
}

function isSameStoredFixture(existing: any, next: PlayerOddsPayload): boolean {
  if (!existing || typeof existing !== "object") return false;
  if (String(existing.event_id ?? "") && String(existing.event_id) === String(next.event_id)) {
    return true;
  }

  const existingKickoff = Date.parse(String(existing.commence_time ?? ""));
  const nextKickoff = Date.parse(String(next.commence_time ?? ""));
  return Boolean(existing.match) &&
    existing.match === next.match &&
    Number.isFinite(existingKickoff) &&
    Number.isFinite(nextKickoff) &&
    Math.abs(existingKickoff - nextKickoff) < 60_000;
}

export function preserveRecentPlayerOdds(
  existing: unknown,
  incoming: PlayerOddsPayload | null
): PlayerOddsPayload | null {
  const previous = existing && typeof existing === "object" ? existing as PlayerOddsPayload : null;

  if (incoming && hasAnyAggregatedPlayerOdds(incoming.markets)) {
    return incoming;
  }

  if (incoming && previous && isSameStoredFixture(previous, incoming) && hasAnyAggregatedPlayerOdds(previous.markets)) {
    return previous;
  }

  if (!incoming && previous && hasAnyAggregatedPlayerOdds(previous.markets)) {
    return previous;
  }

  return incoming ?? previous ?? null;
}

function activeSportKeys(payload: unknown): Set<string> {
  const keys = new Set<string>();
  for (const sport of listFromPayload(payload)) {
    const key = String(sport?.key ?? sport?.sport_key ?? "").trim();
    if (!key) continue;
    if (sport?.active === false) continue;
    keys.add(key);
  }
  return keys;
}

async function propLineGet(path: string, apiKey: string, search?: Record<string, string>): Promise<unknown> {
  const url = new URL(`${PROPLINE_BASE_URL}${path}`);
  if (search) {
    for (const [key, value] of Object.entries(search)) {
      url.searchParams.set(key, value);
    }
  }

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "X-API-Key": apiKey
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000)
  });

  if (!response.ok) {
    throw new Error(`PropLine ${path} returned HTTP ${response.status}.`);
  }

  return response.json();
}

async function listSportKeysToQuery(apiKey: string): Promise<string[]> {
  const keys = [PRIMARY_SPORT_KEY];

  try {
    const sportsPayload = await propLineGet("/sports", apiKey);
    const active = activeSportKeys(sportsPayload);
    for (const sportKey of OPTIONAL_SPORT_KEYS) {
      if (active.size === 0 || active.has(sportKey)) {
        keys.push(sportKey);
      }
    }
  } catch {
    keys.push(...OPTIONAL_SPORT_KEYS);
  }

  return keys;
}

export async function fetchBenPlayerOddsFromPropLine(
  apiKey = process.env.PROPLINE_API_KEY
): Promise<PlayerOddsPayload | null> {
  const key = String(apiKey ?? "").trim();
  if (!key) return null;

  const sportKeys = await listSportKeysToQuery(key);
  const discovered: PropLineEvent[] = [];

  for (const sportKey of sportKeys) {
    try {
      const eventsPayload = await propLineGet(`/sports/${sportKey}/events`, key);
      const match = findNextSheffieldUnitedEvent(listFromPayload(eventsPayload), sportKey);
      if (match) discovered.push(match);
    } catch (error) {
      console.error("PROPLINE_EVENTS_FETCH_FAILED", sportKey, error instanceof Error ? error.message : error);
    }
  }

  const nextEvent = discovered
    .filter(event => {
      const timestamp = event.commence_time ? Date.parse(event.commence_time) : NaN;
      return Number.isFinite(timestamp);
    })
    .sort((left, right) => Date.parse(String(left.commence_time)) - Date.parse(String(right.commence_time)))[0]
    ?? discovered[0]
    ?? null;

  if (!nextEvent) return null;

  const oddsPayload = await propLineGet(
    `/sports/${nextEvent.sport_key}/events/${encodeURIComponent(nextEvent.id)}/odds`,
    key,
    { markets: PROPLINE_PLAYER_PROP_MARKETS.join(",") }
  );

  const oddsRecord = asRecord(unwrapPayload(oddsPayload)) ?? asRecord(oddsPayload);
  const markets = aggregateBenPlayerOdds(oddsPayload);

  return {
    event_id: String(oddsRecord?.id ?? nextEvent.id),
    sport_key: String(oddsRecord?.sport_key ?? nextEvent.sport_key),
    match: matchLabel({
      ...nextEvent,
      home_team: eventTeamName(oddsRecord, "home") || nextEvent.home_team,
      away_team: eventTeamName(oddsRecord, "away") || nextEvent.away_team
    }),
    commence_time: typeof oddsRecord?.commence_time === "string"
      ? oddsRecord.commence_time
      : nextEvent.commence_time,
    updated_at: new Date().toISOString(),
    markets
  };
}

export async function resolvePlayerOddsForRefresh(
  existingPlayerOdds: unknown
): Promise<PlayerOddsPayload | null> {
  try {
    const incoming = await fetchBenPlayerOddsFromPropLine();
    return preserveRecentPlayerOdds(existingPlayerOdds, incoming);
  } catch (error) {
    console.error(
      "PROPLINE_PLAYER_ODDS_REFRESH_FAILED",
      error instanceof Error ? error.message : error
    );
    return preserveRecentPlayerOdds(existingPlayerOdds, null);
  }
}
