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
      incident?.player?.id,
      incident?.assist_id
    ].map((value) => Number(value));
    return ids.includes(playerId);
  }).length;
}

function appearanceOf(fixture: any, status: any) {
  return fixture?.player_status?.appearance ?? status?.appearance ?? null;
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
  playerId = 0
): MatchRecord | null {
  const id = fixtureId(fixture);
  const kickoff = fixtureKickoff(fixture);
  const home = teamName(fixture, "home");
  const away = teamName(fixture, "away");
  if (!id || !kickoff || !home || !away) return null;

  const status = fixture?.player_status ?? fallbackStatus ?? null;
  const appearance = appearanceOf(fixture, status);
  const played = status?.played === true || appearance?.minutes > 0;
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
          Number(incident?.player_id) === playerId &&
          !isOwnGoal(incident)
      ).length
    : 0;
  const assists = playerId
    ? incidentsOf(fixture).filter(
        (incident) => incident?.type === "goal" && Number(incident?.assist_id) === playerId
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
    statusType: String(status?.type ?? "").trim()
  };
  record.slug = matchSlug(record);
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
    byId.set(record.id, {
      ...current,
      ...record,
      appearanceSummary: record.appearanceSummary || current.appearanceSummary,
      minutes: record.minutes ?? current.minutes
    });
  }
  return [...byId.values()].sort((a, b) => Date.parse(b.kickoff) - Date.parse(a.kickoff));
}

export function recordsFromSnapshot(snapshot: any): MatchRecord[] {
  const playerId = Number(snapshot?.player_id) || 0;
  const latestStatus = snapshot?.last_fixture?.player_status ?? snapshot?.player_status?.latest_match ?? null;
  const latest = extractMatchRecord(snapshot?.last_fixture, latestStatus, playerId);
  const archived = Array.isArray(snapshot?.player_status?.completed_matches)
    ? snapshot.player_status.completed_matches
        .map((item: any) => {
          if (item?.slug && item?.id && item?.home && item?.away && item?.kickoff) {
            return item as MatchRecord;
          }
          return extractMatchRecord(item, item?.player_status ?? item, playerId);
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

export function buildMatchSummary(
  record: MatchRecord,
  playerName: string,
  language: "en" | "es"
): string {
  const score = scoreLabel(record);
  const match = `${record.home} vs ${record.away}${score ? ` (${score})` : ""}`;
  const minutes =
    record.minutes !== null && record.minutes !== undefined ? record.minutes : null;
  if (language === "es") {
    const appearance = !record.played
      ? record.statusType === "injured" || /injur/i.test(record.appearanceSummary)
        ? "estaba lesionado"
        : record.statusType === "suspended" || /suspend/i.test(record.appearanceSummary)
          ? "estaba suspendido"
          : record.statusType === "not_selected" || /not in the squad|no fue convocado/i.test(record.appearanceSummary)
            ? "no fue convocado"
            : record.statusType === "unused_substitute" || /unused|didn't come on|no jugó|banca/i.test(record.appearanceSummary)
              ? "quedó en la banca sin ingresar"
              : "no jugó"
      : record.started
        ? "fue titular"
        : "ingresó desde la banca";
    const extras = [
      minutes !== null ? `${minutes} minutos` : null,
      record.goals ? `${record.goals} gol${record.goals === 1 ? "" : "es"}` : null,
      record.assists ? `${record.assists} asistencia${record.assists === 1 ? "" : "s"}` : null,
      record.redCards ? "tarjeta roja" : record.yellowCards ? "tarjeta amarilla" : null
    ].filter(Boolean);
    return `${playerName} ${appearance} en ${match}${extras.length ? `. ${extras.join(", ")}.` : "."}`;
  }

  const appearance = !record.played
    ? record.statusType === "injured" || /injur/i.test(record.appearanceSummary)
      ? "was injured"
      : record.statusType === "suspended" || /suspend/i.test(record.appearanceSummary)
        ? "was suspended"
        : record.statusType === "not_selected" || /not in the squad/i.test(record.appearanceSummary)
          ? "was not in the squad"
          : record.statusType === "unused_substitute" || /unused|didn't come on/i.test(record.appearanceSummary)
            ? "was an unused substitute"
            : "did not play"
    : record.started
      ? "started"
      : "came off the bench";
  const extras = [
    minutes !== null ? `${minutes} minutes` : null,
    record.goals ? `${record.goals} goal${record.goals === 1 ? "" : "s"}` : null,
    record.assists ? `${record.assists} assist${record.assists === 1 ? "" : "s"}` : null,
    record.redCards ? "a red card" : record.yellowCards ? "a yellow card" : null
  ].filter(Boolean);
  return `${playerName} ${appearance} in ${match}${extras.length ? `. Recorded ${extras.join(", ")}.` : "."}`;
}

export function asCompletedMatchList(value: unknown): MatchRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => asObject(item) && Number((item as any).id) > 0) as MatchRecord[];
}
