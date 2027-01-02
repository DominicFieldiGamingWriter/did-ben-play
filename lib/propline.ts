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

  return upcoming[0] ?? null;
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

function marketHasPrice(market: AggregatedPlayerOddsMarket | null | undefined): boolean {
  return Number(market?.bookmaker_count) > 0 && Number(market?.price) > 1;
}

export function preserveRecentPlayerOdds(
  existing: unknown,
  incoming: PlayerOddsPayload | null
): PlayerOddsPayload | null {
  const previous = existing && typeof existing === "object" ? existing as PlayerOddsPayload : null;

  if (incoming && previous && isSameStoredFixture(previous, incoming)) {
    const markets = emptyMarkets();
    for (const key of STORED_PLAYER_ODDS_MARKETS) {
      markets[key] = marketHasPrice(incoming.markets?.[key])
        ? incoming.markets[key]
        : marketHasPrice(previous.markets?.[key])
          ? previous.markets[key]
          : incoming.markets?.[key] ?? previous.markets?.[key] ?? { price: null, bookmaker_count: 0 };
    }
    const keptPreviousPrice = STORED_PLAYER_ODDS_MARKETS.some(key =>
      !marketHasPrice(incoming.markets?.[key]) && marketHasPrice(previous.markets?.[key])
    );
    return {
      ...incoming,
      markets,
      updated_at: keptPreviousPrice && !hasAnyAggregatedPlayerOdds(incoming.markets)
        ? previous.updated_at
        : incoming.updated_at
    };
  }

  if (incoming && hasAnyAggregatedPlayerOdds(incoming.markets)) {
    return incoming;
  }

  if (!incoming && previous && hasAnyAggregatedPlayerOdds(previous.markets)) {
    return previous;
  }

  return incoming ?? previous ?? null;
}

const HOUR_MS = 60 * 60 * 1000;
const SUPPORTED_SPORT_KEYS = [PRIMARY_SPORT_KEY, ...OPTIONAL_SPORT_KEYS];

export type PlayerOddsRefreshRecord = {
  fixture: {
    event_id: string | null;
    sport_key: string | null;
    commence_time: string | null;
    home: string | null;
    away: string | null;
  } | null;
  last_attempt_at: string | null;
  backoff_until: string | null;
  daily_used: number | null;
  daily_remaining: number | null;
  daily_reset: string | null;
  last_status: number | null;
  last_error: string | null;
  rediscover: boolean;
};

export type PlayerOddsRefreshResult = {
  odds: PlayerOddsPayload | null;
  refresh: PlayerOddsRefreshRecord | null;
};

type PropLineResponse = {
  ok: boolean;
  status: number;
  payload: unknown;
  retryAfter: string | null;
  dailyUsed: number | null;
  dailyRemaining: number | null;
  dailyReset: string | null;
};

function headerNumber(headers: Headers, name: string): number | null {
  const raw = headers.get(name);
  if (raw == null || raw === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function nextUtcMidnight(now: number): string {
  const date = new Date(now);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1)).toISOString();
}

export function oddsRefreshIntervalMs(kickoffMs: number, now = Date.now()): number | null {
  const untilKickoff = kickoffMs - now;
  if (!Number.isFinite(untilKickoff) || untilKickoff <= 0) return null;
  if (untilKickoff > 48 * HOUR_MS) return 12 * HOUR_MS;
  if (untilKickoff > 6 * HOUR_MS) return 6 * HOUR_MS;
  return HOUR_MS;
}

function fixtureKickoff(fixture: any): string | null {
  const raw = fixture?.time?.kickoff_at ?? fixture?.time?.start_time ?? fixture?.kickoff_at ??
    fixture?.kickoff ?? fixture?.event_date ?? fixture?.date ?? fixture?.start_time ?? fixture?.commence_time;
  return typeof raw === "string" && Number.isFinite(Date.parse(raw)) ? raw : null;
}

function fixtureTeamName(fixture: any, side: "home" | "away"): string {
  return eventTeamName(fixture, side);
}

function fixtureIsUpcoming(fixture: any, now: number): boolean {
  const kickoff = fixtureKickoff(fixture);
  if (!kickoff || Date.parse(kickoff) <= now) return false;
  const status = String(fixture?.status ?? fixture?.time?.status ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
  return !["live", "inprogress", "inplay", "1sthalf", "halftime", "2ndhalf", "finished", "ft", "aet", "ap", "cancelled", "postponed"].includes(status);
}

export function nextClubOddsFixture(fixtures: unknown, now = Date.now()): any | null {
  const list = Array.isArray(fixtures) ? fixtures : [];
  return list
    .filter(fixture => fixture && fixture.tracked_team_type !== "national" && fixture.fixture_source !== "fotmob")
    .filter(fixture => fixtureIsUpcoming(fixture, now))
    .filter(fixture => isSheffieldUnitedTeam(fixtureTeamName(fixture, "home")) || isSheffieldUnitedTeam(fixtureTeamName(fixture, "away")))
    .sort((left, right) => Date.parse(String(fixtureKickoff(left))) - Date.parse(String(fixtureKickoff(right))))[0] ?? null;
}

function sportKeyForFixture(fixture: any): string | null {
  const leagueId = Number(fixture?.league_id ?? fixture?.league?.id);
  if (leagueId === 12) return "soccer_championship";
  if (leagueId === 39) return "soccer_fa_cup";
  const label = String(fixture?.league?.name ?? fixture?.competition ?? fixture?.league_name ?? "").toLowerCase();
  if (label.includes("fa cup")) return "soccer_fa_cup";
  if (label.includes("efl cup") || label.includes("carabao") || label.includes("league cup")) return "soccer_england_efl_cup";
  if (label.includes("championship")) return "soccer_championship";
  return null;
}

function storedOddsMatchFixture(odds: any, fixture: any): boolean {
  if (!odds || typeof odds !== "object") return false;
  if (!String(odds.event_id ?? "").trim() || !String(odds.sport_key ?? "").trim()) return false;
  const fixtureTime = Date.parse(String(fixtureKickoff(fixture) ?? ""));
  const oddsTime = Date.parse(String(odds.commence_time ?? ""));
  if (!Number.isFinite(fixtureTime) || !Number.isFinite(oddsTime) || Math.abs(fixtureTime - oddsTime) > 3 * HOUR_MS) return false;
  const home = normaliseTeamName(fixtureTeamName(fixture, "home"));
  const away = normaliseTeamName(fixtureTeamName(fixture, "away"));
  const match = normaliseTeamName(odds.match);
  return Boolean(home && away && match.includes(home) && match.includes(away));
}

function eventMatchesFixture(event: PropLineEvent, fixture: any): boolean {
  const fixtureTime = Date.parse(String(fixtureKickoff(fixture) ?? ""));
  const eventTime = event.commence_time ? Date.parse(event.commence_time) : NaN;
  if (!Number.isFinite(fixtureTime) || !Number.isFinite(eventTime) || Math.abs(fixtureTime - eventTime) > 3 * HOUR_MS) return false;
  const home = normaliseTeamName(fixtureTeamName(fixture, "home"));
  const away = normaliseTeamName(fixtureTeamName(fixture, "away"));
  const eventHome = normaliseTeamName(event.home_team);
  const eventAway = normaliseTeamName(event.away_team);
  if (!home || !away || !eventHome || !eventAway) return false;
  const sameOrder = (eventHome.includes(home) || home.includes(eventHome)) && (eventAway.includes(away) || away.includes(eventAway));
  const swapped = (eventHome.includes(away) || away.includes(eventHome)) && (eventAway.includes(home) || home.includes(eventAway));
  return sameOrder || swapped;
}

function readRefreshRecord(value: unknown): PlayerOddsRefreshRecord | null {
  return value && typeof value === "object" ? value as PlayerOddsRefreshRecord : null;
}

function parseResetTime(value: unknown): number | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric > 0) return numeric > 1_000_000_000_000 ? numeric : numeric * 1000;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function quotaResetAt(record: PlayerOddsRefreshRecord | null, now: number): number {
  const stored = parseResetTime(record?.daily_reset);
  if (stored != null) return stored;
  const lastAttempt = Date.parse(String(record?.last_attempt_at ?? ""));
  const anchor = Number.isFinite(lastAttempt) ? lastAttempt : now;
  return Date.parse(nextUtcMidnight(anchor));
}

function quotaExpired(record: PlayerOddsRefreshRecord | null, now: number): boolean {
  return now >= quotaResetAt(record, now);
}

function knownRemaining(record: PlayerOddsRefreshRecord | null, now: number): number | null {
  if (!record || quotaExpired(record, now)) return null;
  return typeof record.daily_remaining === "number" && Number.isFinite(record.daily_remaining)
    ? record.daily_remaining
    : null;
}

function sameOddsTarget(record: PlayerOddsRefreshRecord | null, fixture: any, odds: PlayerOddsPayload | null): boolean {
  const stored = record?.fixture;
  if (!stored || !fixture) return false;
  const fixtureTime = Date.parse(String(fixtureKickoff(fixture) ?? ""));
  const storedTime = Date.parse(String(stored.commence_time ?? ""));
  if (!Number.isFinite(fixtureTime) || !Number.isFinite(storedTime) || Math.abs(fixtureTime - storedTime) > 3 * HOUR_MS) return false;
  const home = normaliseTeamName(fixtureTeamName(fixture, "home"));
  const away = normaliseTeamName(fixtureTeamName(fixture, "away"));
  const storedHome = normaliseTeamName(stored.home);
  const storedAway = normaliseTeamName(stored.away);
  if (!(home && away && storedHome && storedAway && home === storedHome && away === storedAway)) return false;
  const storedEventId = String(stored.event_id ?? "").trim();
  const oddsEventId = String(odds?.event_id ?? "").trim();
  if (storedEventId && oddsEventId && storedEventId !== oddsEventId) return false;
  return true;
}

function retryAfterMs(retryAfter: string | null, now: number): number | null {
  if (!retryAfter) return null;
  const seconds = Number(retryAfter);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const timestamp = Date.parse(retryAfter);
  return Number.isFinite(timestamp) ? Math.max(0, timestamp - now) : null;
}

async function propLineGet(path: string, apiKey: string, search?: Record<string, string>): Promise<PropLineResponse> {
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

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  return {
    ok: response.ok,
    status: response.status,
    payload,
    retryAfter: response.headers.get("retry-after"),
    dailyUsed: headerNumber(response.headers, "x-daily-used"),
    dailyRemaining: headerNumber(response.headers, "x-daily-remaining"),
    dailyReset: response.headers.get("x-daily-reset")
  };
}

function payloadFromEvent(oddsPayload: unknown, event: PropLineEvent): PlayerOddsPayload {
  const oddsRecord = asRecord(unwrapPayload(oddsPayload)) ?? asRecord(oddsPayload);
  return {
    event_id: String(oddsRecord?.id ?? event.id),
    sport_key: String(oddsRecord?.sport_key ?? event.sport_key),
    match: matchLabel({
      ...event,
      home_team: eventTeamName(oddsRecord, "home") || event.home_team,
      away_team: eventTeamName(oddsRecord, "away") || event.away_team
    }),
    commence_time: typeof oddsRecord?.commence_time === "string" ? oddsRecord.commence_time : event.commence_time,
    updated_at: new Date().toISOString(),
    markets: aggregateBenPlayerOdds(oddsPayload)
  };
}

export async function resolvePlayerOddsForRefresh(
  existingPlayerOdds: unknown,
  options: {
    existingRefresh?: unknown;
    clubFixtures?: unknown;
    storedFixtures?: unknown;
    fixtureListLoaded?: boolean;
    fullRefresh?: boolean;
    now?: number;
    apiKey?: string;
  } = {}
): Promise<PlayerOddsRefreshResult> {
  const now = options.now ?? Date.now();
  const previousOdds = existingPlayerOdds && typeof existingPlayerOdds === "object" ? existingPlayerOdds as PlayerOddsPayload : null;
  const previousRefresh = readRefreshRecord(options.existingRefresh);
  const keep = (refresh: PlayerOddsRefreshRecord | null = previousRefresh): PlayerOddsRefreshResult => ({
    odds: preserveRecentPlayerOdds(previousOdds, null),
    refresh
  });

  const fixtureListLoaded = options.fixtureListLoaded !== false;
  const fixture = fixtureListLoaded
    ? nextClubOddsFixture(options.clubFixtures, now)
    : nextClubOddsFixture(options.storedFixtures, now);

  const kickoffMs = fixture ? Date.parse(String(fixtureKickoff(fixture))) : NaN;
  const remaining = knownRemaining(previousRefresh, now);
  if (fixture && remaining != null && remaining <= 200 && kickoffMs - now > 48 * HOUR_MS) {
    return keep();
  }

  const storedBackoff = Date.parse(String(previousRefresh?.backoff_until ?? ""));
  const quotaCap = previousRefresh?.last_status === 429 && previousRefresh.daily_remaining === 0;
  const backoffUntil = quotaCap ? quotaResetAt(previousRefresh, now) : storedBackoff;
  if (Number.isFinite(backoffUntil) && backoffUntil > now) return keep();

  const lastAttempt = Date.parse(String(previousRefresh?.last_attempt_at ?? ""));
  if (!fixture) {
    const recordedNoFixture = previousRefresh?.last_error === "no_fixture" || previousRefresh?.fixture == null && Number.isFinite(lastAttempt);
    if (!options.fullRefresh && recordedNoFixture && Number.isFinite(lastAttempt) && now - lastAttempt < 12 * HOUR_MS) return keep();
    return {
      odds: preserveRecentPlayerOdds(previousOdds, null),
      refresh: {
        fixture: null,
        last_attempt_at: new Date(now).toISOString(),
        backoff_until: previousRefresh?.backoff_until ?? null,
        daily_used: quotaExpired(previousRefresh, now) ? null : previousRefresh?.daily_used ?? null,
        daily_remaining: quotaExpired(previousRefresh, now) ? null : previousRefresh?.daily_remaining ?? null,
        daily_reset: quotaExpired(previousRefresh, now) ? null : previousRefresh?.daily_reset ?? null,
        last_status: previousRefresh?.last_status ?? null,
        last_error: "no_fixture",
        rediscover: false
      }
    };
  }

  const sameTarget = sameOddsTarget(previousRefresh, fixture, previousOdds);
  const interval = oddsRefreshIntervalMs(kickoffMs, now);
  if (interval == null) return keep();
  if (sameTarget && Number.isFinite(lastAttempt) && now - lastAttempt < interval) return keep();

  const apiKey = String(options.apiKey ?? process.env.PROPLINE_API_KEY ?? "").trim();
  if (!apiKey) return keep();

  const recordBase = (response: PropLineResponse | null, error: string | null, rediscover: boolean): PlayerOddsRefreshRecord => ({
    fixture: fixture ? {
      event_id: previousOdds?.event_id ?? null,
      sport_key: previousOdds?.sport_key ?? sportKeyForFixture(fixture),
      commence_time: fixtureKickoff(fixture),
      home: fixtureTeamName(fixture, "home") || null,
      away: fixtureTeamName(fixture, "away") || null
    } : previousRefresh?.fixture ?? null,
    last_attempt_at: new Date(now).toISOString(),
    backoff_until: null,
    daily_used: response?.dailyUsed ?? (quotaExpired(previousRefresh, now) ? null : previousRefresh?.daily_used ?? null),
    daily_remaining: response?.dailyRemaining ?? (quotaExpired(previousRefresh, now) ? null : previousRefresh?.daily_remaining ?? null),
    daily_reset: response?.dailyReset ?? (quotaExpired(previousRefresh, now) ? null : previousRefresh?.daily_reset ?? null),
    last_status: response?.status ?? null,
    last_error: error,
    rediscover
  });

  const fail = (response: PropLineResponse | null, error: string, rediscover = false): PlayerOddsRefreshResult => {
    const refresh = recordBase(response, error, rediscover);
    const status = response?.status ?? 0;
    if (status === 401 || status === 403 || status === 429 || status >= 500) {
      const dailyCap = status === 429 && response?.dailyRemaining === 0;
      const resetAt = parseResetTime(response?.dailyReset) ?? Date.parse(nextUtcMidnight(now));
      const waitMs = dailyCap ? Math.max(0, resetAt - now) : retryAfterMs(response?.retryAfter ?? null, now);
      refresh.backoff_until = new Date(now + (waitMs ?? HOUR_MS)).toISOString();
      if (dailyCap) refresh.backoff_until = new Date(resetAt).toISOString();
    }
    return { odds: preserveRecentPlayerOdds(previousOdds, null), refresh };
  };

  try {
    let event: PropLineEvent | null = null;
    const canDirect = fixture && previousRefresh?.rediscover !== true && storedOddsMatchFixture(previousOdds, fixture);
    if (canDirect && previousOdds) {
      event = {
        id: String(previousOdds.event_id),
        sport_key: String(previousOdds.sport_key),
        home_team: fixtureTeamName(fixture, "home"),
        away_team: fixtureTeamName(fixture, "away"),
        commence_time: previousOdds.commence_time
      };
    } else {
      const sportKeys = fixture && sportKeyForFixture(fixture) ? [sportKeyForFixture(fixture)!] : [...SUPPORTED_SPORT_KEYS];
      for (const sportKey of sportKeys) {
        const eventsResponse = await propLineGet(`/sports/${sportKey}/events`, apiKey);
        if (!eventsResponse.ok) return fail(eventsResponse, `PropLine events returned HTTP ${eventsResponse.status}.`);
        const match = listFromPayload(eventsResponse.payload)
          .map(item => parseEvent(item, sportKey))
          .find((item): item is PropLineEvent => Boolean(item && fixture && eventMatchesFixture(item, fixture) && Date.parse(String(item.commence_time)) > now));
        if (match) {
          event = match;
          break;
        }
      }
    }

    if (!event) {
      return { odds: preserveRecentPlayerOdds(previousOdds, null), refresh: recordBase(null, "no_matching_event", false) };
    }

    const oddsResponse = await propLineGet(
      `/sports/${event.sport_key}/events/${encodeURIComponent(event.id)}/odds`,
      apiKey,
      { markets: PROPLINE_PLAYER_PROP_MARKETS.join(",") }
    );
    if (oddsResponse.status === 404) return fail(oddsResponse, "PropLine odds returned HTTP 404.", true);
    if (!oddsResponse.ok) return fail(oddsResponse, `PropLine odds returned HTTP ${oddsResponse.status}.`);

    const incoming = payloadFromEvent(oddsResponse.payload, event);
    const refresh = recordBase(oddsResponse, hasAnyAggregatedPlayerOdds(incoming.markets) ? null : "empty_markets", false);
    refresh.fixture = {
      event_id: incoming.event_id,
      sport_key: incoming.sport_key,
      commence_time: incoming.commence_time,
      home: event.home_team || null,
      away: event.away_team || null
    };
    return {
      odds: preserveRecentPlayerOdds(previousOdds, incoming),
      refresh
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "PropLine request failed.";
    console.error("PROPLINE_PLAYER_ODDS_REFRESH_FAILED", message);
    return fail(null, message);
  }
}
