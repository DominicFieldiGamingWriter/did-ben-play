export type MatchRecord = {
  id: number;
  slug: string;
  kickoff: string;
  home: string;
  away: string;
  homeScore: number | null;
  awayScore: number | null;
  competition: string;
  trackedTeam: string;
  opponent: string;
  played: boolean;
  started: boolean | null;
  minutes: number | null;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  appearanceSummary: string;
  statusType: string;
  appearanceVersion?: number;
};

export type SeasonStats = {
  matches: number;
  played: number;
  started: number;
  minutes: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
};

function asObject(value: unknown): Record<string, any> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, any>)
    : null;
}

export function fixtureId(fixture: any): number {
  const id = Number(fixture?.id ?? fixture?.event_id);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

export function fixtureKickoff(fixture: any): string | null {
  const value =
    fixture?.time?.kickoff_at ??
    fixture?.time?.start_time ??
    fixture?.kickoff_at ??
    fixture?.kickoff ??
    fixture?.event_date ??
    fixture?.date ??
    fixture?.start_time ??
    null;
  return typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null;
}

function teamName(fixture: any, side: "home" | "away"): string {
  const team =
    fixture?.[side] ??
    fixture?.[`${side}_team`] ??
    fixture?.[`${side}Team`] ??
    fixture?.teams?.[side] ??
    null;
  const candidates = [
    typeof team === "string" ? team : null,
    team?.name,
    team?.team_name,
    team?.team?.name,
    fixture?.[`${side}_team_name`],
    fixture?.[`${side}_name`]
  ];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function scoreValue(fixture: any, side: "home" | "away"): number | null {
  const raw =
    fixture?.[`${side}_score`] ??
    fixture?.score?.[side] ??
    fixture?.scores?.[side] ??
    null;
  if (raw === null || raw === undefined || String(raw).trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function competitionName(fixture: any): string {
  const candidates = [
    fixture?.league?.name,
    fixture?.competition?.name,
    fixture?.tournament?.name,
    fixture?.league_name,
    fixture?.competition_name,
    fixture?.tournament_name,
    typeof fixture?.league === "string" ? fixture.league : null,
    typeof fixture?.competition === "string" ? fixture.competition : null
  ];
  const name = candidates.find((value) => typeof value === "string" && value.trim());
  return typeof name === "string" ? name.trim() : "";
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function matchSlug(record: Pick<MatchRecord, "id" | "kickoff" | "home" | "away">): string {
  const date = record.kickoff.slice(0, 10);
  const home = slugify(record.home) || "home";
  const away = slugify(record.away) || "away";
  return `${date}-${home}-vs-${away}-${record.id}`;
}

function incidentsOf(fixture: any): any[] {
  return Array.isArray(fixture?.incidents) ? fixture.incidents : [];
}

function isOwnGoal(goal: any): boolean {
  if (goal?.is_own_goal === true) return true;
  const values = [goal?.goal_type, goal?.goalType, goal?.subtype, goal?.type_name];
  return values.some((value) =>
    String(value ?? "")
      .toLowerCase()
      .replace(/[-_ ]/g, "")
      .includes("owngoal")
  );
}

function isRedCard(card: any): boolean {
  if (card?.is_red_card === true) return true;
  const type = String(card?.card_type ?? card?.subtype ?? "").toLowerCase();
  return type.includes("red") || type.includes("second");
}

function isYellowCard(card: any): boolean {
  if (isRedCard(card)) return false;
  const type = String(card?.card_type ?? card?.subtype ?? card?.type ?? "").toLowerCase();
  return type.includes("yellow") || type === "card";
}

function playerIncidentCount(
  fixture: any,
  playerId: number,
  predicate: (incident: any) => boolean
): number {
  return incidentsOf(fixture).filter((incident) => {
    if (!predicate(incident)) return false;
    const ids = [
      incident?.player_id,
      incident?.player?.id
    ].map((value) => Number(value));
    return ids.includes(playerId);
  }).length;
}

function appearanceOf(fixture: any, status: any) {
  return fixture?.player_status?.appearance ?? status?.appearance ?? null;
}

const DEFAULT_PLAYER_NAME = "Ben Brereton Díaz";

function positiveAssistId(value: unknown): number {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

export function normalisePlayerName(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function nameTokens(value: unknown): string[] {
  const normalised = normalisePlayerName(value);
  return normalised ? normalised.split(" ") : [];
}

function tokensEqual(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((token, index) => token === right[index]);
}

function isNameSuffix(candidate: string[], tracked: string[]): boolean {
  if (candidate.length < 2 || candidate.length > tracked.length) return false;
  return tokensEqual(candidate, tracked.slice(tracked.length - candidate.length));
}

function isAbbreviatedName(candidate: string[], tracked: string[]): boolean {
  if (candidate.length < 2 || tracked.length < 2) return false;
  const initial = candidate[0];
  if (initial.length !== 1 || !tracked[0].startsWith(initial)) return false;

  const restCandidate = candidate.slice(1);
  const restTracked = tracked.slice(1);
  if (tokensEqual(restCandidate, restTracked)) return true;
  if (restCandidate.length <= restTracked.length && tokensEqual(restCandidate, restTracked.slice(0, restCandidate.length))) {
    return true;
  }
  return isNameSuffix(restCandidate, restTracked);
}

export function playerNamesMatch(candidate: unknown, trackedName: unknown = DEFAULT_PLAYER_NAME): boolean {
  const candidateTokens = nameTokens(candidate);
  const trackedTokens = nameTokens(trackedName || DEFAULT_PLAYER_NAME);
  if (candidateTokens.length === 0 || trackedTokens.length === 0) return false;
  if (tokensEqual(candidateTokens, trackedTokens)) return true;
  if (isNameSuffix(candidateTokens, trackedTokens)) return true;
  return isAbbreviatedName(candidateTokens, trackedTokens);
}

export function incidentAssistId(incident: any): number {
  const candidates = [
    incident?.assist_id,
    incident?.assist_player_id,
    incident?.assistant_id,
    incident?.assist?.id,
    incident?.assist?.player_id,
    incident?.assistant?.id,
    incident?.assistant?.player_id,
    typeof incident?.assist === "number" ? incident.assist : null,
    typeof incident?.assistant === "number" ? incident.assistant : null
  ];
  for (const candidate of candidates) {
    const id = positiveAssistId(candidate);
    if (id) return id;
  }
  return 0;
}

export function incidentAssistName(incident: any): string {
  const candidates = [
    incident?.assist_name,
    incident?.assistant_name,
    incident?.assist?.name,
    incident?.assist?.full_name,
    incident?.assist?.display_name,
    incident?.assist?.player_name,
    incident?.assistant?.name,
    incident?.assistant?.full_name,
    incident?.assistant?.display_name,
    incident?.assistant?.player_name,
    typeof incident?.assist === "string" ? incident.assist : null,
    typeof incident?.assistant === "string" ? incident.assistant : null
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  }
  return "";
}

export function incidentAssistMatchesPlayer(
  incident: any,
  playerId: number,
  playerName: string = DEFAULT_PLAYER_NAME
): boolean {
  const assistId = incidentAssistId(incident);
  if (assistId > 0) return playerId > 0 && assistId === playerId;
  return playerNamesMatch(incidentAssistName(incident), playerName);
}

export function isIndexableMatch(record: MatchRecord | null): record is MatchRecord {
  if (!record) return false;
  if (!record.id || !record.home || !record.away || !record.kickoff) return false;
  if (record.home === "Unknown" || record.away === "Unknown") return false;
  return (
    record.appearanceSummary.trim().length > 0 ||
    record.started !== null ||
    record.statusType.length > 0
  );
}

export function extractMatchRecord(
  fixture: any,
  fallbackStatus: any = null,
  playerId = 0,
  playerName = "Ben Brereton Díaz"
): MatchRecord | null {
  const id = fixtureId(fixture);
  const kickoff = fixtureKickoff(fixture);
  const home = teamName(fixture, "home");
  const away = teamName(fixture, "away");
  if (!id || !kickoff || !home || !away) return null;

  const status = fixture?.player_status ?? fallbackStatus ?? null;
  const appearance = appearanceOf(fixture, status);
  const played =
    status?.played === true ||
    appearance?.minutes > 0 ||
    status?.type === "started" ||
    status?.type === "substitute" ||
    status?.type === "played";
  const started =
    appearance?.started === true
      ? true
      : appearance?.started === false
        ? false
        : status?.type === "started"
          ? true
          : null;
  const minutesRaw = appearance?.minutes;
  const minutes =
    minutesRaw === null || minutesRaw === undefined || minutesRaw === ""
      ? played
        ? null
        : status?.type === "unknown"
          ? null
          : 0
      : Number(minutesRaw);
  const trackedTeam =
    String(fixture?.tracked_team_name ?? fixture?.tracked_team?.name ?? "").trim() ||
    (fixture?.tracked_team_type === "national" ? "" : "");
  const opponent =
    trackedTeam && trackedTeam === home
      ? away
      : trackedTeam && trackedTeam === away
        ? home
        : "";

  const goals = playerId
    ? incidentsOf(fixture).filter(
        (incident) =>
          incident?.type === "goal" &&
          Number(incident?.player_id ?? incident?.player?.id) === playerId &&
          !isOwnGoal(incident)
      ).length
    : 0;
  const assists = playerId
    ? incidentsOf(fixture).filter(
        (incident) =>
          incident?.type === "goal" &&
          incidentAssistMatchesPlayer(incident, playerId, playerName)
      ).length
    : 0;
  const yellowCards = playerId
    ? playerIncidentCount(fixture, playerId, (incident) => incident?.type === "card" && isYellowCard(incident))
    : 0;
  const redCards = playerId
    ? playerIncidentCount(
        fixture,
        playerId,
        (incident) => (incident?.type === "card" || incident?.is_red_card === true) && isRedCard(incident)
      )
    : 0;

  const record: MatchRecord = {
    id,
    slug: "",
    kickoff,
    home,
    away,
    homeScore: scoreValue(fixture, "home"),
    awayScore: scoreValue(fixture, "away"),
    competition: competitionName(fixture),
    trackedTeam,
    opponent,
    played: Boolean(played),
    started,
    minutes: Number.isFinite(minutes as number) ? (minutes as number) : null,
    goals,
    assists,
    yellowCards,
    redCards,
    appearanceSummary: String(appearance?.summary ?? status?.summary ?? status?.label ?? "").trim(),
    statusType: String(status?.type ?? "").trim(),
    appearanceVersion: Number(status?.appearanceVersion ?? appearance?.appearanceVersion) || undefined
  };
  record.slug = matchSlug(record);
  return reconcileMatchRecord(record);
}

export function reconcileMatchRecord(record: MatchRecord): MatchRecord {
  const evidence =
    record.goals > 0 ||
    record.assists > 0 ||
    record.yellowCards > 0 ||
    record.redCards > 0 ||
    (record.minutes !== null && record.minutes > 0);
  if (evidence && !record.played) {
    const started = record.statusType === "not_selected" || record.statusType === "unknown" ? null : record.started;
    return {
      ...record,
      played: true,
      started,
      minutes: record.minutes && record.minutes > 0 ? record.minutes : null,
      statusType: started === true ? "started" : "played",
      appearanceSummary: record.appearanceSummary
    };
  }
  if (!record.played && record.statusType !== "unknown") {
    return { ...record, goals: 0, assists: 0 };
  }
  if (record.statusType === "unknown" && !record.played) {
    return { ...record, goals: 0, assists: 0, minutes: record.minutes && record.minutes > 0 ? record.minutes : null };
  }
  return record;
}

export function compactMatchRecord(record: MatchRecord): MatchRecord {
  return { ...record };
}

export function mergeMatchRecords(records: Array<MatchRecord | null | undefined>): MatchRecord[] {
  const byId = new Map<number, MatchRecord>();
  for (const candidate of records) {
    if (!candidate || !isIndexableMatch(candidate)) continue;
    const record = candidate;
    const current = byId.get(record.id);
    if (!current) {
      byId.set(record.id, record);
      continue;
    }
    const incomingVersion = Number(record.appearanceVersion) || 0;
    const currentVersion = Number(current.appearanceVersion) || 0;
    const preferred = incomingVersion >= currentVersion ? record : current;
    const fallback = preferred === record ? current : record;
    byId.set(record.id, {
      ...fallback,
      ...preferred,
      appearanceSummary: preferred.appearanceSummary || fallback.appearanceSummary,
      minutes: preferred.minutes ?? fallback.minutes
    });
  }
  return [...byId.values()].sort((a, b) => Date.parse(b.kickoff) - Date.parse(a.kickoff));
}

export function recordsFromSnapshot(snapshot: any): MatchRecord[] {
  const playerId = Number(snapshot?.player_id) || 0;
  const playerName = String(snapshot?.player_name ?? "Ben Brereton Díaz");
  const latestStatus = snapshot?.last_fixture?.player_status ?? snapshot?.player_status?.latest_match ?? null;
  const latest = extractMatchRecord(snapshot?.last_fixture, latestStatus, playerId, playerName);
  const archived = Array.isArray(snapshot?.player_status?.completed_matches)
    ? snapshot.player_status.completed_matches
        .map((item: any) => {
          if (item?.slug && item?.id && item?.home && item?.away && item?.kickoff) {
            return reconcileMatchRecord(item as MatchRecord);
          }
          return extractMatchRecord(item, item?.player_status ?? item, playerId, playerName);
        })
        .filter(Boolean)
    : [];
  return mergeMatchRecords([latest, ...archived]);
}

export function findMatchBySlug(records: MatchRecord[], slug: string): MatchRecord | null {
  const decoded = decodeURIComponent(slug);
  return (
    records.find((record) => record.slug === decoded) ??
    records.find((record) => String(record.id) === decoded) ??
    records.find((record) => decoded.endsWith(`-${record.id}`)) ??
    null
  );
}

export function seasonStartIso(now = new Date()): string {
  const year = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  return `${year}-07-01T00:00:00.000Z`;
}

export function seasonRecords(records: MatchRecord[], now = new Date()): MatchRecord[] {
  const start = Date.parse(seasonStartIso(now));
  return records.filter((record) => Date.parse(record.kickoff) >= start);
}

export function summariseSeason(records: MatchRecord[]): SeasonStats {
  return records.reduce<SeasonStats>(
    (stats, record) => {
      stats.matches += 1;
      if (record.played) stats.played += 1;
      if (record.started) stats.started += 1;
      stats.minutes += Number(record.minutes) || 0;
      stats.goals += record.goals;
      stats.assists += record.assists;
      stats.yellowCards += record.yellowCards;
      stats.redCards += record.redCards;
      return stats;
    },
    { matches: 0, played: 0, started: 0, minutes: 0, goals: 0, assists: 0, yellowCards: 0, redCards: 0 }
  );
}

export function scoreLabel(record: MatchRecord): string {
  if (record.homeScore === null || record.awayScore === null) return "";
  return `${record.homeScore}–${record.awayScore}`;
}

export function formatMatchDate(kickoff: string, locale: string, timeZone: string): string {
  const parsed = new Date(kickoff);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone
  }).format(parsed);
}

function appearancePhrase(record: MatchRecord, language: "en" | "es"): string {
  const unknown = record.statusType === "unknown" || (!record.played && record.started === null && record.statusType !== "not_selected" && record.statusType !== "unused_substitute" && record.statusType !== "injured" && record.statusType !== "suspended");
  if (language === "es") {
    if (record.played) {
      if (record.started === true || record.statusType === "started") return "Fue titular";
      if (record.started === false || record.statusType === "substitute") return "Ingresó desde la banca";
      return "Jugó";
    }
    if (record.statusType === "injured" || /injur/i.test(record.appearanceSummary)) return "Lesionado";
    if (record.statusType === "suspended" || /suspend/i.test(record.appearanceSummary)) return "Suspendido";
    if (record.statusType === "unused_substitute" || /unused|didn't come on|suplente sin minutos|banca/i.test(record.appearanceSummary)) {
      return "Suplente sin minutos";
    }
    if (record.statusType === "not_selected" || /not in the squad|no fue convocado/i.test(record.appearanceSummary)) {
      return "No fue convocado";
    }
    if (unknown) return "Estado no confirmado";
    return "No jugó";
  }

  if (record.played) {
    if (record.started === true || record.statusType === "started") return "Started";
    if (record.started === false || record.statusType === "substitute") return "Came off the bench";
    return "Played";
  }
  if (record.statusType === "injured" || /injur/i.test(record.appearanceSummary)) return "Injured";
  if (record.statusType === "suspended" || /suspend/i.test(record.appearanceSummary)) return "Suspended";
  if (record.statusType === "unused_substitute" || /unused|didn't come on/i.test(record.appearanceSummary)) {
    return "Unused substitute";
  }
  if (record.statusType === "not_selected" || /not in the squad/i.test(record.appearanceSummary)) {
    return "Not in the squad";
  }
  if (unknown) return "Status unknown";
  return "Did not play";
}

export function buildMatchSummary(
  record: MatchRecord,
  playerName: string,
  language: "en" | "es"
): string {
  const resolved = reconcileMatchRecord(record);
  const score = scoreLabel(resolved);
  const match = `${resolved.home} vs ${resolved.away}${score ? ` (${score})` : ""}`;
  const minutes =
    resolved.minutes !== null && resolved.minutes !== undefined ? resolved.minutes : null;
  const phrase = appearancePhrase(resolved, language);
  const extras = language === "es"
    ? [
        resolved.played && minutes !== null ? `${minutes} min` : null,
        resolved.played && resolved.goals ? `${resolved.goals} gol${resolved.goals === 1 ? "" : "es"}` : null,
        resolved.played && resolved.assists ? `${resolved.assists} asistencia${resolved.assists === 1 ? "" : "s"}` : null,
        resolved.played && resolved.redCards ? "tarjeta roja" : resolved.played && resolved.yellowCards ? "tarjeta amarilla" : null
      ].filter(Boolean)
    : [
        resolved.played && minutes !== null ? `${minutes} mins` : null,
        resolved.played && resolved.goals ? `${resolved.goals} goal${resolved.goals === 1 ? "" : "s"}` : null,
        resolved.played && resolved.assists ? `${resolved.assists} assist${resolved.assists === 1 ? "" : "s"}` : null,
        resolved.played && resolved.redCards ? "a red card" : resolved.played && resolved.yellowCards ? "a yellow card" : null
      ].filter(Boolean);
  const detail = extras.length ? `${phrase} · ${extras.join(", ")}` : phrase;
  return `${playerName}: ${detail}. ${match}.`;
}

export function asCompletedMatchList(value: unknown): MatchRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => asObject(item) && Number((item as any).id) > 0) as MatchRecord[];
}

export type MatchNeighbors = {
  previous: MatchRecord | null;
  next: MatchRecord | null;
  related: MatchRecord[];
};

export function matchNeighbors(matches: MatchRecord[], slug: string, relatedCount = 3): MatchNeighbors {
  const current = findMatchBySlug(matches, slug);
  if (!current) {
    return { previous: null, next: null, related: [] };
  }

  const index = matches.findIndex((match) => match.id === current.id);
  const next = index > 0 ? matches[index - 1] : null;
  const previous = index >= 0 && index < matches.length - 1 ? matches[index + 1] : null;
  const excluded = new Set([current.id, previous?.id, next?.id].filter((id): id is number => Boolean(id)));

  const sameCompetition = matches.filter(
    (match) => !excluded.has(match.id) && current.competition && match.competition === current.competition
  );
  const remainder = matches.filter(
    (match) => !excluded.has(match.id) && !sameCompetition.some((candidate) => candidate.id === match.id)
  );
  const related = [...sameCompetition, ...remainder].slice(0, Math.max(2, Math.min(relatedCount, 3)));

  return { previous, next, related };
}

export function matchBreadcrumbName(match: MatchRecord): string {
  return `${match.home} vs ${match.away}`;
}
