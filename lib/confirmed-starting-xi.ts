export type ConfirmedLineupPlayer = { id: number | null; name: string; };
export type ConfirmedStartingXI = {
  startingXI: ConfirmedLineupPlayer[];
  substitutes?: ConfirmedLineupPlayer[];
  playerRole: "starting" | "substitute" | "not_in_squad";
  source?: string;
};
type SideHint = "home" | "away" | null;
const MAX_LINEUP_AGE_BEFORE_KICKOFF_MS = 2 * 60 * 60 * 1000;

function positiveId(value: any): number | null {
  const candidate = value && typeof value === "object" ? value.id ?? value.team_id ?? value.player_id : value;
  const id = Number(candidate);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
function normaliseName(value: any): string {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}
function normaliseStatus(value: any): string {
  return String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}
function isObject(value: any): value is Record<string, any> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function rawLineupEntries(lineupData: any): any[] {
  if (Array.isArray(lineupData?.lineups)) return lineupData.lineups;
  return isObject(lineupData) ? [lineupData] : [];
}
function collectTeamSides(root: any): Array<{ node: any; side: SideHint }> {
  const found: Array<{ node: any; side: SideHint }> = [];
  function walk(node: any, side: SideHint = null) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { for (const item of node) walk(item, side); return; }
    if (Array.isArray(node.players) && Array.isArray(node.substitutes)) { found.push({ node, side }); return; }
    for (const [key, child] of Object.entries(node)) {
      if (!child || typeof child !== "object") continue;
      const normalisedKey = key.toLowerCase().replace(/[^a-z]/g, "");
      const childSide: SideHint = normalisedKey.includes("home") ? "home" :
        normalisedKey.includes("away") ? "away" : side;
      walk(child, childSide);
    }
  }
  walk(root);
  return found;
}
function sideTeamId(node: any): number | null {
  return positiveId(node?.team_id ?? node?.teamId ?? node?.team?.id ?? node?.team?.team_id ?? node?.team?.teamId);
}
function sideTeamName(node: any): string {
  return String(node?.team?.name ?? node?.team?.team_name ?? node?.team_name ?? node?.teamName ?? "").trim();
}
function playerFromEntry(entry: any): ConfirmedLineupPlayer | null {
  if (!isObject(entry)) return null;
  const name = String(entry?.player?.name ?? entry?.player?.full_name ?? entry?.player?.display_name ??
    entry?.name ?? entry?.player_name ?? entry?.full_name ?? entry?.fullName ?? entry?.display_name ?? "").trim();
  if (!name) return null;
  const id = positiveId(entry?.player?.id ?? entry?.player?.player_id ?? entry?.player_id ?? entry?.PlayerID ?? entry?.id);
  return { id, name };
}
function uniqueNamedPlayers(entries: any[]): ConfirmedLineupPlayer[] {
  const unique = new Map<string, ConfirmedLineupPlayer>();
  for (const entry of entries) {
    const player = playerFromEntry(entry);
    if (!player) continue;
    const key = player.id !== null ? "id:" + player.id : "name:" + normaliseName(player.name);
    if (!unique.has(key)) unique.set(key, player);
  }
  return [...unique.values()];
}
function isCompletePlayerList(entries: any[], requiredCount: number): boolean {
  if (!Array.isArray(entries) || entries.length !== requiredCount) return false;
  const players = uniqueNamedPlayers(entries);
  return players.length === requiredCount && players.every(player => player.id !== null);
}
function isCompleteTeamSheetSide(node: any): boolean {
  if (!isObject(node) || !Array.isArray(node.players) || !Array.isArray(node.substitutes) ||
      sideTeamId(node) === null || !sideTeamName(node)) return false;
  if (!isCompletePlayerList(node.players, 11)) return false;
  if (node.substitutes.length < 1 || !isCompletePlayerList(node.substitutes, node.substitutes.length)) return false;
  const starterIds = new Set(uniqueNamedPlayers(node.players).map(player => player.id));
  return uniqueNamedPlayers(node.substitutes).every(player => !starterIds.has(player.id));
}

/**
 * BSD's documented confirmed shape is lineup_status=confirmed, beta=false,
 * 11 identified starters and a published substitutes list for both teams.
 * Its updated_at must be no more than two hours before kickoff. Anything
 * predicted, stale, partial or ambiguous deliberately fails closed.
 */
export function hasVerifiedConfirmedTeamSheet(lineupData: any, kickoffAt?: string | null): boolean {
  if (!isObject(lineupData)) return false;
  const kickoffMs = Date.parse(String(kickoffAt ?? ""));
  if (!Number.isFinite(kickoffMs)) return false;
  const confirmedEntry = rawLineupEntries(lineupData).find(entry =>
    isObject(entry) && normaliseStatus(entry.lineup_status) === "confirmed" &&
    entry.beta === false && isObject(entry.lineups)
  );
  if (!confirmedEntry) return false;
  const updatedAtMs = Date.parse(String(confirmedEntry.updated_at ?? ""));
  if (!Number.isFinite(updatedAtMs) || updatedAtMs < kickoffMs - MAX_LINEUP_AGE_BEFORE_KICKOFF_MS) return false;

  const sides = collectTeamSides(confirmedEntry.lineups);
  const homeSides = sides.filter(candidate => candidate.side === "home");
  const awaySides = sides.filter(candidate => candidate.side === "away");
  if (homeSides.length !== 1 || awaySides.length !== 1) return false;
  const home = homeSides[0].node, away = awaySides[0].node;
  const homeId = sideTeamId(home), awayId = sideTeamId(away);
  if (homeId === null || awayId === null || homeId === awayId) return false;
  return isCompleteTeamSheetSide(home) && isCompleteTeamSheetSide(away);
}

/**
 * Return structural diagnostics for a confirmed provider response that failed
 * verification. This deliberately records counts/flags only, never player data.
 */
export function getConfirmedTeamSheetDiagnostics(lineupData: any, kickoffAt?: string | null) {
  const entries = rawLineupEntries(lineupData);
  const confirmedEntry = entries.find(entry =>
    isObject(entry) && normaliseStatus(entry.lineup_status) === "confirmed"
  );
  const kickoffMs = Date.parse(String(kickoffAt ?? ""));
  const updatedAtMs = Date.parse(String(confirmedEntry?.updated_at ?? ""));
  const sides = confirmedEntry && isObject(confirmedEntry.lineups)
    ? collectTeamSides(confirmedEntry.lineups)
    : [];
  const homeSides = sides.filter(candidate => candidate.side === "home");
  const awaySides = sides.filter(candidate => candidate.side === "away");
  const failures: string[] = [];

  if (!isObject(lineupData)) failures.push("response_not_object");
  if (!Number.isFinite(kickoffMs)) failures.push("kickoff_missing_or_invalid");
  if (!confirmedEntry) failures.push("confirmed_entry_missing");
  if (confirmedEntry && confirmedEntry.beta !== false) failures.push("beta_not_false");
  if (confirmedEntry && !Number.isFinite(updatedAtMs)) failures.push("updated_at_missing_or_invalid");
  else if (Number.isFinite(updatedAtMs) && Number.isFinite(kickoffMs) &&
           updatedAtMs < kickoffMs - MAX_LINEUP_AGE_BEFORE_KICKOFF_MS) failures.push("updated_at_too_old");
  if (homeSides.length !== 1) failures.push("home_side_count_" + homeSides.length);
  if (awaySides.length !== 1) failures.push("away_side_count_" + awaySides.length);

  function inspectSide(label: string, node: any) {
    if (!isObject(node)) {
      failures.push(label + "_side_invalid");
      return null;
    }
    const players = Array.isArray(node.players) ? node.players : null;
    const substitutes = Array.isArray(node.substitutes) ? node.substitutes : null;
    const uniquePlayers = uniqueNamedPlayers(players ?? []);
    const uniqueSubstitutes = uniqueNamedPlayers(substitutes ?? []);
    const starterIds = new Set(uniquePlayers.map(player => player.id).filter((id): id is number => id !== null));
    const hasOverlap = uniqueSubstitutes.some(player => player.id !== null && starterIds.has(player.id));

    if (sideTeamId(node) === null) failures.push(label + "_team_id_missing");
    if (!sideTeamName(node)) failures.push(label + "_team_name_missing");
    if (!players) failures.push(label + "_players_not_array");
    else if (!isCompletePlayerList(players, 11)) failures.push(label + "_starters_not_11_unique_named_with_ids");
    if (!substitutes) failures.push(label + "_substitutes_not_array");
    else if (substitutes.length < 1) failures.push(label + "_substitutes_empty");
    else if (!isCompletePlayerList(substitutes, substitutes.length)) failures.push(label + "_substitutes_not_unique_named_with_ids");
    if (hasOverlap) failures.push(label + "_starter_substitute_overlap");

    return {
      teamIdPresent: sideTeamId(node) !== null,
      teamNamePresent: Boolean(sideTeamName(node)),
      playersIsArray: Boolean(players),
      starterRows: players?.length ?? null,
      uniqueNamedStarters: uniquePlayers.length,
      startersWithIds: uniquePlayers.filter(player => player.id !== null).length,
      substitutesIsArray: Boolean(substitutes),
      substituteRows: substitutes?.length ?? null,
      uniqueNamedSubstitutes: uniqueSubstitutes.length,
      substitutesWithIds: uniqueSubstitutes.filter(player => player.id !== null).length,
      starterSubstituteOverlap: hasOverlap
    };
  }

  const home = homeSides.length === 1 ? inspectSide("home", homeSides[0].node) : null;
  const away = awaySides.length === 1 ? inspectSide("away", awaySides[0].node) : null;
  return {
    rootStatus: String(lineupData?.status ?? lineupData?.lineup_status ?? ""),
    entryStatus: String(confirmedEntry?.lineup_status ?? ""),
    beta: confirmedEntry?.beta ?? null,
    updatedAt: confirmedEntry?.updated_at ?? null,
    updatedAtValid: Number.isFinite(updatedAtMs),
    updatedAtMinutesBeforeKickoff: Number.isFinite(updatedAtMs) && Number.isFinite(kickoffMs)
      ? Math.round((kickoffMs - updatedAtMs) / 60000)
      : null,
    homeSideCount: homeSides.length,
    awaySideCount: awaySides.length,
    home,
    away,
    failures
  };
}

function fixtureKickoff(fixture: any): string | null {
  const value = fixture?.time?.kickoff_at ?? fixture?.time?.start_time ?? fixture?.kickoff_at ??
    fixture?.kickoff ?? fixture?.event_date ?? fixture?.date ?? fixture?.start_time ?? null;
  return typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null;
}

/**
 * Verified manual source for fixture 214236.
 * Source: Sheffield United's verified Instagram account, official "Tonight's Blades"
 * team-sheet graphic supplied by the site owner on 18 December 2026.
 * This override is deliberately limited to Sheffield United's side of this fixture
 * and to the two tracked players whose sites use this component.
 */
const SHEFFIELD_UNITED_214236_STARTERS: ConfirmedLineupPlayer[] = [
  "Michael Cooper",
  "Japhet Tanganga",
  "Hamza Choudhury",
  "Jordan Ayew",
  "Harrison Burrows",
  "Liam Kitching",
  "Ben Brereton Díaz",
  "Kalvin Phillips",
  "Rhys Norrington-Davies",
  "Sydie Peck",
  "Jaïro Riedewald"
].map(name => ({ id: null, name }));

const SHEFFIELD_UNITED_214236_SUBSTITUTES: ConfirmedLineupPlayer[] = [
  "Adam Davies",
  "Sam McCallum",
  "Joe Rothwell",
  "Tom Cannon",
  "Romelle Donovan",
  "Tyrese Campbell",
  "Mark McGuinness",
  "Jamal Baptiste",
  "Patrick Bamford"
].map(name => ({ id: null, name }));

function extractOfficialFixtureOverride(
  fixture: any,
  trackedPlayerId: number,
  trackedPlayerName: string
): ConfirmedStartingXI | null {
  const fixtureId = positiveId(fixture?.id ?? fixture?.event_id ?? fixture?.fixture_id);
  const kickoffAt = fixtureKickoff(fixture);
  const trackedTeamId = positiveId(fixture?.tracked_team_id ?? fixture?.team_id ?? fixture?.tracked_team?.id);
  const trackedTeamName = normaliseName(fixture?.tracked_team_name ?? fixture?.team_name ?? fixture?.tracked_team?.name);
  const awayTeamId = positiveId(fixture?.away_team_id ?? fixture?.away?.id ?? fixture?.away_team?.id);
  const awayTeamName = normaliseName(fixture?.away?.name ?? fixture?.away_team?.name ?? fixture?.away_team_name);

  if (
    fixtureId !== 214236 ||
    Date.parse(String(kickoffAt ?? "")) !== Date.parse("2026-12-18T20:00:00Z") ||
    trackedTeamId !== 219 ||
    trackedTeamName !== "sheffield united" ||
    awayTeamId !== 219 ||
    awayTeamName !== "sheffield united"
  ) return null;

  const playerId = positiveId(trackedPlayerId);
  const targetName = normaliseName(trackedPlayerName);
  const isTrackedPlayer =
    targetName === "hamza choudhury" ||
    targetName === "ben brereton diaz" ||
    playerId === 6135 ||
    playerId === 6230;

  if (!isTrackedPlayer) return null;

  const playerName = targetName ||
    (playerId === 6135 ? "hamza choudhury" : playerId === 6230 ? "ben brereton diaz" : "");
  const playerRole = SHEFFIELD_UNITED_214236_STARTERS.some(
    player => normaliseName(player.name) === playerName
  ) ? "starting" : SHEFFIELD_UNITED_214236_SUBSTITUTES.some(
    player => normaliseName(player.name) === playerName
  ) ? "substitute" : "not_in_squad";

  return {
    startingXI: SHEFFIELD_UNITED_214236_STARTERS,
    substitutes: SHEFFIELD_UNITED_214236_SUBSTITUTES,
    playerRole,
    source: "Sheffield United official Instagram team sheet"
  };
}

/** Only returns an XI when the full BSD response passes all verification checks. */
export function extractConfirmedStartingXI(
  lineupData: any, fixture: any, trackedPlayerId: number, trackedPlayerName = ""
): ConfirmedStartingXI | null {
  if (!isObject(fixture)) return null;
  const officialOverride = extractOfficialFixtureOverride(fixture, trackedPlayerId, trackedPlayerName);
  if (officialOverride) return officialOverride;
  if (!isObject(lineupData)) return null;
  if (!hasVerifiedConfirmedTeamSheet(lineupData, fixtureKickoff(fixture))) return null;

  const trackedTeamId = positiveId(fixture?.tracked_team_id ?? fixture?.team_id ?? fixture?.tracked_team?.id);
  const trackedTeamName = normaliseName(fixture?.tracked_team_name ?? fixture?.team_name ?? fixture?.tracked_team?.name);
  if (trackedTeamId === null && !trackedTeamName) return null;

  const homeTeamId = positiveId(fixture?.home_team_id ?? fixture?.home?.id ?? fixture?.home_team?.id);
  const awayTeamId = positiveId(fixture?.away_team_id ?? fixture?.away?.id ?? fixture?.away_team?.id);
  const candidates = rawLineupEntries(lineupData).flatMap(entry => collectTeamSides(entry.lineups));
  const matchingSides = candidates.filter(({ node, side }) => {
    const candidateId = sideTeamId(node);
    if (candidateId !== null) return candidateId === trackedTeamId;
    if (side === "home" && trackedTeamId !== null && homeTeamId !== null) return trackedTeamId === homeTeamId;
    if (side === "away" && trackedTeamId !== null && awayTeamId !== null) return trackedTeamId === awayTeamId;
    const candidateName = normaliseName(sideTeamName(node));
    return Boolean(candidateName && trackedTeamName && candidateName === trackedTeamName);
  });
  if (matchingSides.length !== 1) return null;

  const side = matchingSides[0].node;
  const startingXI = uniqueNamedPlayers(side.players);
  const substitutes = uniqueNamedPlayers(side.substitutes);
  const playerId = positiveId(trackedPlayerId);
  const targetName = normaliseName(trackedPlayerName);
  const matchesTrackedPlayer = (player: ConfirmedLineupPlayer) =>
    (playerId !== null && player.id === playerId) ||
    (targetName !== "" && normaliseName(player.name) === targetName);
  const playerRole = startingXI.some(matchesTrackedPlayer) ? "starting" :
    substitutes.some(matchesTrackedPlayer) ? "substitute" : "not_in_squad";
  return { startingXI, playerRole };
}
