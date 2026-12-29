import type { MatchRecord } from "./match-record";

export const APPEARANCE_VERSION = 2;
export const FULL_MATCH_MINUTES = 90;

export type TeamSource = {
  teamId: number;
  teamName: string;
  teamType: "club" | "previous_club" | "national";
};

export type AppearanceClassification = {
  listed: boolean;
  started: boolean | null;
  played: boolean;
  minutes: number | null;
  type: string;
  summary: string;
};

function positiveId(value: any): number {
  const id = Number(value?.id ?? value?.team_id ?? value);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

function teamNameOf(value: any): string {
  return String(value?.name ?? value?.team_name ?? value ?? "").trim();
}

function normaliseName(value: any): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function previousClubCandidates(player: any, currentTeamId: number): TeamSource[] {
  const raw = [
    player?.parent_team,
    player?.parentTeam,
    player?.loan_from,
    player?.loanFrom,
    player?.previous_team,
    player?.previousTeam,
    player?.from_team,
    ...(Array.isArray(player?.teams) ? player.teams : []),
    ...(Array.isArray(player?.transfers) ? player.transfers.map((item: any) => item?.from_team ?? item?.from ?? item?.team) : [])
  ];
  const found = new Map<number, TeamSource>();
  for (const item of raw) {
    const teamId = positiveId(item);
    const teamName = teamNameOf(item);
    if (!teamId || teamId === currentTeamId) continue;
    found.set(teamId, { teamId, teamName, teamType: "previous_club" });
  }
  return [...found.values()];
}

function playerIdOf(entry: any): number {
  return positiveId(entry?.player?.id ?? entry?.player?.player_id ?? entry?.player_id ?? entry?.id);
}

function playerNameOf(entry: any): string {
  return String(
    entry?.player?.name ??
      entry?.player?.full_name ??
      entry?.player?.display_name ??
      entry?.name ??
      entry?.player_name ??
      entry?.full_name ??
      ""
  ).trim();
}

function namesMatch(entryName: string, playerName: string): boolean {
  const left = normaliseName(entryName);
  const right = normaliseName(playerName);
  if (!left || !right) return false;
  if (left === right) return true;
  return left.includes("brereton") && right.includes("brereton");
}

function playerMatches(entry: any, playerId: number, playerName: string): boolean {
  const id = playerIdOf(entry);
  if (playerId > 0 && id === playerId) return true;
  return namesMatch(playerNameOf(entry), playerName);
}

function playerInList(list: any, playerId: number, playerName: string): boolean {
  return Array.isArray(list) && list.some((player: any) => playerMatches(player, playerId, playerName));
}

function uniqueCount(list: any): number {
  if (!Array.isArray(list)) return 0;
  const seen = new Set<string>();
  for (const entry of list) {
    const id = playerIdOf(entry);
    const name = normaliseName(playerNameOf(entry));
    const key = id ? `id:${id}` : name ? `name:${name}` : "";
    if (key) seen.add(key);
  }
  return seen.size;
}

type TeamSheet = {
  starters: any[];
  substitutes: any[];
  missing: any[];
  teamId: number;
  teamName: string;
  complete: boolean;
};

function asList(value: any): any[] {
  return Array.isArray(value) ? value : [];
}

function sheetFromNode(node: any): TeamSheet | null {
  if (!node || typeof node !== "object") return null;
  const starters = asList(node.starting_xi ?? node.startXI ?? node.players ?? node.lineup);
  const substitutes = asList(node.substitutes ?? node.bench);
  const missing = asList(node.missing_players ?? node.sidelined ?? node.unavailable);
  if (starters.length === 0 && substitutes.length === 0 && missing.length === 0) return null;
  return {
    starters,
    substitutes,
    missing,
    teamId: positiveId(node?.team_id ?? node?.teamId ?? node?.team?.id ?? node?.team?.team_id),
    teamName: teamNameOf(node?.team?.name ?? node?.team_name ?? node?.teamName ?? node?.team),
    complete: uniqueCount(starters) === 11 && Array.isArray(node.substitutes ?? node.bench)
  };
}

function collectTeamSheets(lineups: any): TeamSheet[] {
  const sheets: TeamSheet[] = [];
  const seen = new Set<any>();

  function walk(node: any) {
    if (!node || typeof node !== "object" || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const sheet = sheetFromNode(node);
    if (sheet) sheets.push(sheet);
    for (const child of Object.values(node)) {
      if (child && typeof child === "object") walk(child);
    }
  }

  walk(lineups);
  return sheets;
}

function minutesFromStats(playerStats: any[], playerId: number): number | null {
  for (const group of playerStats) {
    const players = group?.players ?? group?.player_stats ?? (Array.isArray(group) ? group : []);
    if (!Array.isArray(players)) continue;
    for (const entry of players) {
      if (Number(entry?.player?.id ?? entry?.player_id ?? entry?.id) !== playerId) continue;
      const candidates = [
        entry?.minutes,
        entry?.statistics?.[0]?.minutes,
        entry?.statistics?.[0]?.games?.minutes,
        entry?.games?.minutes
      ];
      for (const candidate of candidates) {
        const value = Number(candidate);
        if (Number.isFinite(value) && value >= 0 && value <= 130) return value;
      }
    }
  }
  return null;
}

function incidentMinute(incident: any): number | null {
  const candidates = [incident?.minute, incident?.min, incident?.event_minute, incident?.minute_value, incident?.time?.minute];
  for (const candidate of candidates) {
    const value = Number(candidate);
    if (Number.isFinite(value) && value >= 0 && value <= 130) return value;
  }
  return null;
}

function incidentPlayerIds(incident: any): number[] {
  return [
    incident?.player_id,
    incident?.player?.id,
    incident?.player_in_id,
    incident?.player_in?.id,
    incident?.player_out_id,
    incident?.player_out?.id,
    incident?.assist_id,
    incident?.assist?.id
  ]
    .map((value) => Number(value))
    .filter((value) => Number.isSafeInteger(value) && value > 0);
}

function incidentType(incident: any): string {
  return String(incident?.type ?? incident?.incident_type ?? incident?.event_type ?? "")
    .trim()
    .toLowerCase();
}

function isRedCard(incident: any): boolean {
  if (incident?.is_red_card === true) return true;
  const type = String(incident?.card_type ?? incident?.subtype ?? incidentType(incident)).toLowerCase();
  return type.includes("red") || type.includes("second");
}

function playerEvents(incidents: any[], playerId: number) {
  const subOn: number[] = [];
  const subOff: number[] = [];
  let scored = false;
  let assisted = false;
  let carded = false;
  let sentOffAt: number | null = null;

  for (const incident of incidents) {
    const type = incidentType(incident);
    const minute = incidentMinute(incident);
    const inId = Number(incident?.player_in_id ?? incident?.player_in?.id);
    const outId = Number(incident?.player_out_id ?? incident?.player_out?.id);
    if (type.includes("sub") && inId === playerId && minute !== null) subOn.push(minute);
    if (type.includes("sub") && outId === playerId && minute !== null) subOff.push(minute);

    const scorerId = Number(incident?.player_id ?? incident?.player?.id);
    const assistId = Number(incident?.assist_id ?? incident?.assist?.id);
    if (type.includes("goal") && scorerId === playerId && incident?.is_own_goal !== true) scored = true;
    if (type.includes("goal") && assistId === playerId) assisted = true;
    if ((type.includes("card") || incident?.is_red_card === true) && scorerId === playerId) {
      carded = true;
      if (isRedCard(incident) && minute !== null) sentOffAt = sentOffAt === null ? minute : Math.min(sentOffAt, minute);
    }
    if (incidentPlayerIds(incident).includes(playerId) && (type.includes("goal") || type.includes("card") || type.includes("sub"))) {
      // Presence in a match incident is enough to prove the player was involved.
    }
  }

  return {
    subOnAt: subOn.length ? Math.min(...subOn) : null,
    subOffAt: subOff.length ? Math.min(...subOff) : null,
    scored,
    assisted,
    carded,
    sentOffAt,
    involved: scored || assisted || carded || subOn.length > 0 || subOff.length > 0
  };
}

export function deriveMinutes(options: {
  started: boolean | null;
  subOnAt: number | null;
  subOffAt: number | null;
  sentOffAt: number | null;
  statsMinutes: number | null;
  played: boolean;
}): number | null {
  if (!options.played) return 0;
  if (options.statsMinutes !== null && options.statsMinutes > 0) return options.statsMinutes;

  const leaveAt = [options.subOffAt, options.sentOffAt].filter((value): value is number => value !== null);
  const end = leaveAt.length ? Math.min(...leaveAt) : FULL_MATCH_MINUTES;

  if (options.started === true || (options.started !== false && options.subOnAt === null)) {
    return end;
  }
  if (options.subOnAt !== null) {
    return Math.max(0, end - options.subOnAt);
  }
  return options.statsMinutes;
}

function appearanceSummary(type: string, minutes: number | null): string {
  if (type === "started") return minutes !== null ? `Started · ${minutes} mins` : "Started";
  if (type === "substitute") return minutes !== null ? `Came off the bench · ${minutes} mins` : "Came off the bench";
  if (type === "unused_substitute") return "Unused substitute";
  if (type === "not_selected") return "Not in the squad";
  if (type === "injured") return "Injured";
  if (type === "suspended") return "Suspended";
  if (type === "played") return minutes !== null ? `Played · ${minutes} mins` : "Played";
  return "Status unknown";
}

export function classifyAppearance(
  lineups: any,
  playerStats: any[],
  incidents: any[],
  playerId: number,
  options: { playerName?: string; trackedTeamName?: string; trackedTeamId?: number } = {}
): AppearanceClassification {
  const playerName = options.playerName ?? "Ben Brereton Díaz";
  const trackedTeamName = normaliseName(options.trackedTeamName ?? "");
  const trackedTeamId = Number(options.trackedTeamId) || 0;
  const sheets = collectTeamSheets(lineups);
  const events = playerEvents(Array.isArray(incidents) ? incidents : [], playerId);
  const statsMinutes = minutesFromStats(Array.isArray(playerStats) ? playerStats : [], playerId);

  const matchingSheets = sheets.filter((sheet) => {
    if (trackedTeamId && sheet.teamId) return sheet.teamId === trackedTeamId;
    if (trackedTeamName && sheet.teamName) return normaliseName(sheet.teamName) === trackedTeamName;
    return true;
  });
  const relevant = matchingSheets.length ? matchingSheets : sheets;

  let listed = false;
  let started = false;
  let absence = "";
  let completeSquad = false;

  for (const sheet of relevant) {
    if (playerInList(sheet.starters, playerId, playerName)) {
      listed = true;
      started = true;
    }
    if (playerInList(sheet.substitutes, playerId, playerName)) listed = true;
    const missingHit = sheet.missing.find((player: any) => playerMatches(player, playerId, playerName));
    if (missingHit) {
      absence = String(missingHit?.reason ?? missingHit?.type ?? missingHit?.status ?? missingHit?.injury ?? "").toLowerCase();
    }
    if (sheet.complete) completeSquad = true;
  }

  const playedFromEvents = events.involved || (statsMinutes !== null && statsMinutes > 0);
  const played = started || events.subOnAt !== null || playedFromEvents;
  const cameOn = played && !started && (events.subOnAt !== null || (listed && !started));
  const startedFinal = played && !cameOn;

  if (played) {
    const minutes = deriveMinutes({
      started: startedFinal,
      subOnAt: events.subOnAt,
      subOffAt: events.subOffAt,
      sentOffAt: events.sentOffAt,
      statsMinutes,
      played: true
    });
    const type = startedFinal ? "started" : "substitute";
    return {
      listed: true,
      started: startedFinal,
      played: true,
      minutes,
      type,
      summary: appearanceSummary(type, minutes)
    };
  }

  if (absence.includes("injur")) {
    return { listed: false, started: false, played: false, minutes: 0, type: "injured", summary: appearanceSummary("injured", 0) };
  }
  if (absence.includes("suspend")) {
    return { listed: false, started: false, played: false, minutes: 0, type: "suspended", summary: appearanceSummary("suspended", 0) };
  }
  if (listed) {
    return {
      listed: true,
      started: false,
      played: false,
      minutes: 0,
      type: "unused_substitute",
      summary: appearanceSummary("unused_substitute", 0)
    };
  }
  if (completeSquad) {
    return {
      listed: false,
      started: false,
      played: false,
      minutes: 0,
      type: "not_selected",
      summary: appearanceSummary("not_selected", 0)
    };
  }
  return {
    listed: false,
    started: null,
    played: false,
    minutes: null,
    type: "unknown",
    summary: appearanceSummary("unknown", null)
  };
}

export function recordNeedsAppearanceRewrite(record: MatchRecord | null | undefined): boolean {
  if (!record) return true;
  if (Number((record as MatchRecord & { appearanceVersion?: number }).appearanceVersion) !== APPEARANCE_VERSION) return true;
  if (!record.played && (record.goals > 0 || record.assists > 0 || record.yellowCards > 0 || record.redCards > 0)) return true;
  if (record.played && (record.minutes === null || record.minutes === undefined)) return true;
  return false;
}

export function pruneSeasonArchive(records: MatchRecord[], sources: TeamSource[]): MatchRecord[] {
  const currentClub = sources.find((source) => source.teamType === "club")?.teamName ?? "";
  const previousClubs = new Set(
    sources.filter((source) => source.teamType === "previous_club").map((source) => source.teamName.toLowerCase())
  );
  const currentInvolvement = records
    .filter((record) => record.trackedTeam === currentClub && (record.played || record.statusType === "unused_substitute" || record.started !== null))
    .map((record) => Date.parse(record.kickoff))
    .filter((value) => Number.isFinite(value));
  const firstCurrent = currentInvolvement.length ? Math.min(...currentInvolvement) : null;

  return records.filter((record) => {
    const kickoff = Date.parse(record.kickoff);
    if (record.trackedTeam === currentClub && firstCurrent !== null && kickoff < firstCurrent - 12 * 60 * 60 * 1000) {
      return record.played || record.statusType === "unused_substitute";
    }
    if (previousClubs.has(record.trackedTeam.toLowerCase()) && firstCurrent !== null && kickoff > firstCurrent) {
      return false;
    }
    return true;
  });
}
