import type { MatchRecord } from "./match-record";

const VERIFIED_SOUTHAMPTON_FALLBACK_IDS = new Set([4926016, 4911101, 4911086, 5016487]);

export const APPEARANCE_VERSION = 5;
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

export function isSouthamptonFirstTeamName(name: unknown): boolean {
  const raw = String(name ?? "").trim();
  if (!raw) return false;
  if (/\b(?:xi|u\s?21|u\s?23|women|ladies)\b/i.test(raw)) return false;
  return normaliseName(raw) === "southampton";
}

export function selectSouthamptonFirstTeam(teams: unknown): any | null {
  const list = Array.isArray(teams) ? teams : [];
  return list.find((team) => isSouthamptonFirstTeamName(team?.name ?? team?.team_name)) ?? null;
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

function positiveAssistId(value: unknown): number {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

function nameTokens(value: unknown): string[] {
  const normalised = normaliseName(value);
  return normalised ? normalised.split(" ") : [];
}

function tokensEqual(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((token, index) => token === right[index]);
}

function isNameSuffix(candidate: string[], tracked: string[]): boolean {
  if (candidate.length < 2 || candidate.length > tracked.length) return false;
  return tokensEqual(candidate, tracked.slice(tracked.length - candidate.length));
}

function playerNamesMatch(candidate: unknown, trackedName: unknown): boolean {
  const candidateTokens = nameTokens(candidate);
  const trackedTokens = nameTokens(trackedName);
  if (candidateTokens.length === 0 || trackedTokens.length === 0) return false;
  if (tokensEqual(candidateTokens, trackedTokens)) return true;
  if (isNameSuffix(candidateTokens, trackedTokens)) return true;
  if (candidateTokens.length < 2 || trackedTokens.length < 2) return false;
  const initial = candidateTokens[0];
  if (initial.length !== 1 || !trackedTokens[0].startsWith(initial)) return false;
  const restCandidate = candidateTokens.slice(1);
  const restTracked = trackedTokens.slice(1);
  if (tokensEqual(restCandidate, restTracked)) return true;
  if (restCandidate.length <= restTracked.length && tokensEqual(restCandidate, restTracked.slice(0, restCandidate.length))) {
    return true;
  }
  return isNameSuffix(restCandidate, restTracked);
}

function incidentAssistId(incident: any): number {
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

function incidentAssistName(incident: any): string {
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

function incidentAssistMatchesPlayer(incident: any, playerId: number, playerName: string): boolean {
  const assistId = incidentAssistId(incident);
  if (assistId > 0) return playerId > 0 && assistId === playerId;
  return playerNamesMatch(incidentAssistName(incident), playerName);
}

function isRedCard(incident: any): boolean {
  if (incident?.is_red_card === true) return true;
  const type = String(incident?.card_type ?? incident?.subtype ?? incidentType(incident)).toLowerCase();
  return type.includes("red") || type.includes("second");
}

function playerEvents(incidents: any[], playerId: number, playerName: string) {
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
    if (type.includes("goal") && scorerId === playerId && incident?.is_own_goal !== true) scored = true;
    if (type.includes("goal") && incidentAssistMatchesPlayer(incident, playerId, playerName)) assisted = true;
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

function englishMinutes(minutes: number): string {
  return `${minutes} min${minutes === 1 ? "" : "s"}`;
}

function appearanceSummary(type: string, minutes: number | null): string {
  if (type === "started") return minutes !== null ? `Started · ${englishMinutes(minutes)}` : "Started";
  if (type === "substitute") return minutes !== null ? `Came off the bench · ${englishMinutes(minutes)}` : "Came off the bench";
  if (type === "unused_substitute") return "Unused substitute";
  if (type === "not_selected") return "Not in the squad";
  if (type === "injured") return "Injured";
  if (type === "suspended") return "Suspended";
  if (type === "played") return minutes !== null ? `Played · ${englishMinutes(minutes)}` : "Played";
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
  const events = playerEvents(Array.isArray(incidents) ? incidents : [], playerId, playerName);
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
  if (!String(record.opponent ?? "").trim()) return true;
  if (/southampton/i.test(String(record.trackedTeam ?? "")) && !isSouthamptonFirstTeamName(record.trackedTeam)) return true;
  if (/^(?:efl cup|league cup|english league cup)$/i.test(String(record.competition ?? "").trim())) return true;
  return false;
}

function matchIdentity(record: MatchRecord): string {
  const day = String(record.kickoff ?? "").slice(0, 10);
  const home = String(record.home ?? "").trim().toLowerCase();
  const away = String(record.away ?? "").trim().toLowerCase();
  if (!day || !home || !away) return "";
  return `${day}|${[home, away].sort().join("|")}`;
}

export function dedupeSeasonArchive(records: MatchRecord[]): MatchRecord[] {
  const byIdentity = new Map<string, MatchRecord>();
  const unmatched: MatchRecord[] = [];
  for (const record of records) {
    const key = matchIdentity(record);
    if (!key) {
      unmatched.push(record);
      continue;
    }
    const current = byIdentity.get(key);
    if (!current) {
      byIdentity.set(key, record);
      continue;
    }
    const currentFallback = VERIFIED_SOUTHAMPTON_FALLBACK_IDS.has(current.id);
    const incomingFallback = VERIFIED_SOUTHAMPTON_FALLBACK_IDS.has(record.id);
    if (currentFallback && !incomingFallback) {
      byIdentity.set(key, record);
      continue;
    }
    if (!currentFallback && incomingFallback) continue;
    const incomingVersion = Number(record.appearanceVersion) || 0;
    const currentVersion = Number(current.appearanceVersion) || 0;
    byIdentity.set(key, incomingVersion >= currentVersion ? record : current);
  }
  return [...byIdentity.values(), ...unmatched].sort((a, b) => Date.parse(b.kickoff) - Date.parse(a.kickoff));
}

export function pruneSeasonArchive(records: MatchRecord[], sources: TeamSource[]): MatchRecord[] {
  const currentClub = sources.find((source) => source.teamType === "club")?.teamName ?? "";
  const previousClubs = new Set(
    sources.filter((source) => source.teamType === "previous_club").map((source) => source.teamName.toLowerCase())
  );
  const currentJoin = records
    .filter((record) => record.trackedTeam === currentClub && (record.played || record.statusType === "unused_substitute"))
    .map((record) => Date.parse(record.kickoff))
    .filter((value) => Number.isFinite(value));
  const firstCurrentAppearance = currentJoin.length ? Math.min(...currentJoin) : null;

  return dedupeSeasonArchive(records).filter((record) => {
    const kickoff = Date.parse(record.kickoff);
    if (previousClubs.has(record.trackedTeam.toLowerCase()) && firstCurrentAppearance !== null && kickoff > firstCurrentAppearance) {
      return false;
    }
    return true;
  });
}
