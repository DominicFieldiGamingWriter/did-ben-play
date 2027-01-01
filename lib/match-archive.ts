import {
  findTeam,
  getFixtureIncidents,
  getFixturePlayerStats,
  getLeagueById,
  getLineups,
  getPlayer,
  getSeasonFinishedFixtures,
  getSeasonFinishedFixturesByName
} from "./bsd";
import { isClubFriendlyFixture, isClubFriendlyMatch } from "./club-friendlies";
import { isFinalFixture } from "./fixture-lifecycle";
import {
  compactMatchRecord,
  extractMatchRecord,
  fixtureKickoff,
  isIndexableMatch,
  mergeMatchRecords,
  seasonStartIso,
  type MatchRecord
} from "./match-record";
import {
  APPEARANCE_VERSION,
  classifyAppearance,
  isSouthamptonFirstTeamName,
  previousClubCandidates,
  pruneSeasonArchive,
  recordNeedsAppearanceRewrite,
  selectSouthamptonFirstTeam,
  type TeamSource
} from "./match-archive-logic";
import {
  BEN_PREVIOUS_CLUB_NAME,
  getVerifiedSouthamptonFinishedFixtures,
  isBenPreviousClubWindow,
  isVerifiedPreviousClubFallbackFixture,
  mergePreviousClubFixtures
} from "./southampton-previous-club-fixtures";
import { getSupabaseAdmin } from "./supabase";

const ARCHIVE_LIMIT = 80;
const REFRESH_BATCH_SIZE = 4;
const BACKFILL_BATCH_SIZE = 4;

function positiveId(value: any): number {
  const id = Number(value?.id ?? value?.team_id ?? value);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

async function competitionNameForFixture(fixture: any): Promise<string> {
  const existing =
    fixture?.league?.name ??
    fixture?.competition?.name ??
    fixture?.league_name ??
    fixture?.competition_name ??
    (typeof fixture?.competition === "string" ? fixture.competition : "") ??
    "";
  if (typeof existing === "string" && existing.trim()) return existing.trim();
  const leagueId = Number(fixture?.league_id ?? fixture?.league?.id);
  if (!Number.isSafeInteger(leagueId) || leagueId <= 0) return "";
  const league = await getLeagueById(leagueId);
  return typeof league?.name === "string" ? league.name.trim() : "";
}

async function enrichFixture(fixture: any, playerId: number, source: TeamSource) {
  const eventId = Number(fixture?.id ?? fixture?.event_id);
  if (!Number.isSafeInteger(eventId) || eventId <= 0) return null;

  if (isVerifiedPreviousClubFallbackFixture(fixture)) {
    const competition = await competitionNameForFixture(fixture);
    const record = extractMatchRecord(
      {
        ...fixture,
        competition,
        tracked_team_id: source.teamId,
        tracked_team_name: source.teamName,
        tracked_team_type: "club"
      },
      fixture.player_status,
      playerId,
      "Ben Brereton Díaz"
    );
    return record ? { ...record, appearanceVersion: APPEARANCE_VERSION } : null;
  }

  const [lineupsResult, statsResult, incidentsResult] = await Promise.allSettled([
    getLineups(eventId),
    getFixturePlayerStats(eventId),
    getFixtureIncidents(eventId)
  ]);

  const lineups = lineupsResult.status === "fulfilled" ? lineupsResult.value : null;
  const playerStats = statsResult.status === "fulfilled" ? statsResult.value : [];
  const incidents = incidentsResult.status === "fulfilled" ? incidentsResult.value : [];
  if (!lineups && incidents.length === 0 && playerStats.length === 0) {
    // Keep the fixture, but do not guess squad status without provider evidence.
  }

  const appearance = classifyAppearance(
    lineups,
    Array.isArray(playerStats) ? playerStats : [playerStats],
    incidents,
    playerId,
    {
      playerName: "Ben Brereton Díaz",
      trackedTeamName: source.teamName,
      trackedTeamId: source.teamId
    }
  );
  const competition = await competitionNameForFixture(fixture);
  const enriched = {
    ...fixture,
    competition,
    tracked_team_id: source.teamId,
    tracked_team_name: source.teamName,
    tracked_team_type: source.teamType === "national" ? "national" : "club",
    incidents,
    player_status: {
      played: appearance.played,
      type: appearance.type,
      appearanceVersion: APPEARANCE_VERSION,
      appearance: {
        started: appearance.started,
        minutes: appearance.minutes,
        summary: appearance.summary,
        appearanceVersion: APPEARANCE_VERSION
      }
    }
  };

  const record = extractMatchRecord(enriched, enriched.player_status, playerId, "Ben Brereton Díaz");
  return record ? { ...record, appearanceVersion: APPEARANCE_VERSION } : null;
}

async function lookupSouthamptonClub(currentTeamId: number): Promise<TeamSource | null> {
  try {
    const teams = await findTeam(BEN_PREVIOUS_CLUB_NAME);
    const saints = selectSouthamptonFirstTeam(teams);
    const teamId = positiveId(saints);
    if (teamId && teamId !== currentTeamId) {
      return { teamId, teamName: BEN_PREVIOUS_CLUB_NAME, teamType: "previous_club" };
    }
  } catch (error) {
    console.error("Previous club lookup failed:", error);
  }
  return { teamId: 0, teamName: BEN_PREVIOUS_CLUB_NAME, teamType: "previous_club" };
}

async function resolvePreviousClubs(player: any, currentTeamId: number, currentTeamName: string): Promise<TeamSource[]> {
  const fromProfile = previousClubCandidates(player, currentTeamId);
  const found = new Map<number, TeamSource>();

  // Ben started 2026-27 at Southampton before the 28 August loan to Sheffield United.
  if (/sheffield united/i.test(currentTeamName)) {
    for (const club of fromProfile) {
      if (isSouthamptonFirstTeamName(club.teamName) && club.teamId !== currentTeamId) {
        found.set(club.teamId, { ...club, teamName: BEN_PREVIOUS_CLUB_NAME });
      }
    }
    if (![...found.values()].some((club) => isSouthamptonFirstTeamName(club.teamName))) {
      const southampton = await lookupSouthamptonClub(currentTeamId);
      if (southampton) found.set(southampton.teamId || -1, southampton);
    }
    return [...found.values()];
  }

  for (const club of fromProfile) found.set(club.teamId, club);
  return [...found.values()];
}

async function listSeasonFixtures(source: TeamSource, seasonStart: string) {
  let fixtures: any[] = [];
  if (source.teamId > 0) fixtures = await getSeasonFinishedFixtures(source.teamId, seasonStart);
  else if (source.teamName) fixtures = await getSeasonFinishedFixturesByName(source.teamName, seasonStart);

  if (source.teamType === "previous_club") {
    fixtures = fixtures.filter((fixture) => isBenPreviousClubWindow(fixtureKickoff(fixture), seasonStart));
    if (/southampton/i.test(source.teamName)) {
      fixtures = mergePreviousClubFixtures(fixtures, getVerifiedSouthamptonFinishedFixtures(seasonStart));
    }
  }
  return fixtures;
}

async function collectSeasonSources(snapshot: any): Promise<{ playerId: number; sources: TeamSource[]; seasonStart: string }> {
  const playerId = Number(snapshot?.player_id) || 6230;
  const currentTeamId = Number(snapshot?.team_id) || 0;
  const currentTeamName = String(snapshot?.team_name ?? "");
  const national = snapshot?.player_status?.national_team_reference ?? {};
  const player = await getPlayer(playerId).catch(() => null);
  const previous = await resolvePreviousClubs(player, currentTeamId, currentTeamName);
  const sources: TeamSource[] = [];
  if (currentTeamId > 0) sources.push({ teamId: currentTeamId, teamName: currentTeamName, teamType: "club" });
  sources.push(...previous);
  const nationalId = Number(national?.id) || 0;
  const nationalName = String(national?.name ?? "Chile");
  if (nationalId > 0 || nationalName) {
    sources.push({ teamId: nationalId, teamName: nationalName, teamType: "national" });
  }
  return { playerId, sources, seasonStart: seasonStartIso() };
}

export async function buildCompletedMatchArchive({
  existing,
  lastFixture,
  latestStatus,
  playerId,
  clubTeamId,
  clubTeamName,
  nationalTeamId,
  nationalTeamName,
  batchSize = REFRESH_BATCH_SIZE
}: {
  existing: unknown;
  lastFixture: any;
  latestStatus: any;
  playerId: number;
  clubTeamId: number;
  clubTeamName: string;
  nationalTeamId: number;
  nationalTeamName: string;
  batchSize?: number;
}): Promise<MatchRecord[]> {
  const current = extractMatchRecord(lastFixture, latestStatus, playerId, "Ben Brereton Díaz");
  const snapshot = {
    player_id: playerId,
    team_id: clubTeamId,
    team_name: clubTeamName,
    player_status: {
      completed_matches: existing,
      national_team_reference: { id: nationalTeamId, name: nationalTeamName }
    },
    last_fixture: lastFixture
  };
  const result = await backfillSeasonMatchArchive(snapshot, { batchSize, seed: current });
  return result.matches;
}

export async function backfillSeasonMatchArchive(
  snapshot: any,
  options: { batchSize?: number; seed?: MatchRecord | null } = {}
) {
  const batchSize = options.batchSize ?? BACKFILL_BATCH_SIZE;
  const { playerId, sources, seasonStart } = await collectSeasonSources(snapshot);
  const seasonStartMs = Date.parse(seasonStart);
  const archived = mergeMatchRecords([
    options.seed ?? extractMatchRecord(snapshot?.last_fixture, snapshot?.last_fixture?.player_status ?? snapshot?.player_status?.latest_match, playerId, String(snapshot?.player_name ?? "Ben Brereton Díaz")),
    ...(Array.isArray(snapshot?.player_status?.completed_matches) ? snapshot.player_status.completed_matches : [])
  ]).filter((record) => Date.parse(record.kickoff) >= seasonStartMs);

  const archivedById = new Map(archived.map((record) => [record.id, record]));
  const pending: Array<{ fixture: any; source: TeamSource }> = [];
  const sourceCounts: Record<string, number> = {};

  for (const source of sources) {
    let fixtures: any[] = [];
    try {
      fixtures = await listSeasonFixtures(source, seasonStart);
    } catch (error) {
      console.error("Season fixture lookup failed:", source, error);
      if (source.teamType === "previous_club" && /southampton/i.test(source.teamName)) {
        fixtures = getVerifiedSouthamptonFinishedFixtures(seasonStart);
      } else {
        continue;
      }
    }
    sourceCounts[`${source.teamType}:${source.teamName || source.teamId}`] = fixtures.length;
    for (const fixture of fixtures) {
      const id = Number(fixture?.id ?? fixture?.event_id);
      const kickoff = fixtureKickoff(fixture);
      const existing = archivedById.get(id);
      if (!id || !isFinalFixture(fixture) || !kickoff || Date.parse(kickoff) < seasonStartMs) continue;
      if (isClubFriendlyFixture({ ...fixture, tracked_team_type: source.teamType, tracked_team_name: source.teamName })) continue;
      if (source.teamType === "previous_club" && !isBenPreviousClubWindow(kickoff, seasonStart)) continue;
      if (existing && !recordNeedsAppearanceRewrite(existing)) continue;
      pending.push({
        fixture: {
          ...fixture,
          tracked_team_id: source.teamId,
          tracked_team_name: source.teamName,
          tracked_team_type: source.teamType === "national" ? "national" : "club"
        },
        source
      });
    }
  }

  const additions: MatchRecord[] = [];
  const skipped: number[] = [];
  for (const item of pending.slice(0, batchSize)) {
    try {
      const record = await enrichFixture(item.fixture, playerId, item.source);
      if (isIndexableMatch(record)) {
        additions.push(compactMatchRecord({ ...record, appearanceVersion: APPEARANCE_VERSION }));
        archivedById.set(record.id, record);
      } else {
        skipped.push(Number(item.fixture?.id ?? item.fixture?.event_id));
      }
    } catch (error) {
      console.error("Season match enrichment failed:", error);
      skipped.push(Number(item.fixture?.id ?? item.fixture?.event_id));
    }
  }

  const matches = pruneSeasonArchive(mergeMatchRecords([...archived, ...additions]), sources)
    .filter((record) => Date.parse(record.kickoff) >= seasonStartMs)
    .filter((record) => !isClubFriendlyMatch(record))
    .slice(0, ARCHIVE_LIMIT);

  return {
    matches,
    processed: additions.length,
    remaining: Math.max(0, pending.length - Math.min(batchSize, pending.length)),
    pending: pending.length,
    skipped,
    seasonStart,
    sourceCounts,
    sources
  };
}

export async function runSeasonMatchArchiveBackfill(batchSize = BACKFILL_BATCH_SIZE) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.from("player_page").select("*").eq("id", 1).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Player page row is missing.");

  const result = await backfillSeasonMatchArchive(data, { batchSize });
  const playerStatus = data.player_status && typeof data.player_status === "object" ? data.player_status : {};
  const { error: saveError } = await supabase
    .from("player_page")
    .update({
      player_status: {
        ...playerStatus,
        completed_matches: result.matches,
        excluded_friendly_matches: [
          ...(Array.isArray(playerStatus.excluded_friendly_matches) ? playerStatus.excluded_friendly_matches : []),
          ...(Array.isArray(playerStatus.completed_matches) ? playerStatus.completed_matches : [])
        ]
          .filter((record: any) => isClubFriendlyMatch(record))
          .map((record: any) => ({ id: record.id, slug: record.slug, home: record.home, away: record.away, competition: record.competition ?? "" }))
          .filter((record: any, index: number, list: any[]) => list.findIndex((item) => item.id === record.id) === index)
      },
      updated_at: new Date().toISOString()
    })
    .eq("id", 1);
  if (saveError) throw saveError;
  return result;
}
