import { getFixtureIncidents, getFixturePlayerStats, getLineups, getRecentFinishedFixtures } from "./bsd";
import { isFinalFixture } from "./fixture-lifecycle";
import {
  compactMatchRecord,
  extractMatchRecord,
  isIndexableMatch,
  mergeMatchRecords,
  type MatchRecord
} from "./match-record";

const ARCHIVE_LIMIT = 40;
const ENRICH_LIMIT = 6;

function lineupHasPlayer(lineups: any, playerId: number): { listed: boolean; started: boolean } {
  const entries = Array.isArray(lineups?.lineups) ? lineups.lineups : Array.isArray(lineups) ? lineups : [lineups];
  for (const entry of entries) {
    const starters = entry?.starting_xi ?? entry?.startXI ?? entry?.lineup ?? [];
    const substitutes = entry?.substitutes ?? entry?.bench ?? [];
    const starterHit = Array.isArray(starters) && starters.some((player: any) => Number(player?.player?.id ?? player?.id ?? player?.player_id) === playerId);
    const benchHit = Array.isArray(substitutes) && substitutes.some((player: any) => Number(player?.player?.id ?? player?.id ?? player?.player_id) === playerId);
    if (starterHit || benchHit) return { listed: true, started: starterHit };
  }
  return { listed: false, started: false };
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

async function enrichFixture(fixture: any, playerId: number, trackedTeamName: string, teamType: string) {
  const eventId = Number(fixture?.id ?? fixture?.event_id);
  if (!Number.isSafeInteger(eventId) || eventId <= 0) return null;

  const [lineupsResult, statsResult, incidentsResult] = await Promise.allSettled([
    getLineups(eventId),
    getFixturePlayerStats(eventId),
    getFixtureIncidents(eventId)
  ]);

  const lineups = lineupsResult.status === "fulfilled" ? lineupsResult.value : null;
  const playerStats = statsResult.status === "fulfilled" ? statsResult.value : [];
  const incidents = incidentsResult.status === "fulfilled" ? incidentsResult.value : [];
  if (!lineups && incidents.length === 0 && playerStats.length === 0) return null;

  const lineup = lineupHasPlayer(lineups, playerId);
  const minutes = minutesFromStats(Array.isArray(playerStats) ? playerStats : [playerStats], playerId);
  const played = lineup.started || (minutes !== null && minutes > 0);
  const appearanceSummary = !lineup.listed && !played
    ? "Not in the squad."
    : played
      ? lineup.started
        ? `Started. Played ${minutes ?? "some"} mins.`
        : `Didn't start. Subbed on. Played ${minutes ?? "some"} mins.`
      : "Didn't start. Didn't come on.";

  const enriched = {
    ...fixture,
    tracked_team_name: trackedTeamName,
    tracked_team_type: teamType,
    incidents,
    player_status: {
      played,
      type: !lineup.listed && !played ? "not_selected" : played ? (lineup.started ? "started" : "substitute") : "unused_substitute",
      appearance: {
        started: lineup.started,
        minutes: played ? minutes : 0,
        summary: appearanceSummary
      }
    }
  };

  return extractMatchRecord(enriched, enriched.player_status, playerId);
}

export async function buildCompletedMatchArchive({
  existing,
  lastFixture,
  latestStatus,
  playerId,
  clubTeamId,
  clubTeamName,
  nationalTeamId,
  nationalTeamName
}: {
  existing: unknown;
  lastFixture: any;
  latestStatus: any;
  playerId: number;
  clubTeamId: number;
  clubTeamName: string;
  nationalTeamId: number;
  nationalTeamName: string;
}): Promise<MatchRecord[]> {
  const current = extractMatchRecord(lastFixture, latestStatus, playerId);
  const archived = mergeMatchRecords([
    current,
    ...(Array.isArray(existing) ? (existing as MatchRecord[]) : [])
  ]);
  const known = new Set(archived.map((record) => record.id));
  const additions: MatchRecord[] = [];

  const sources: Array<{ teamId: number; teamName: string; teamType: string }> = [];
  if (clubTeamId > 0) sources.push({ teamId: clubTeamId, teamName: clubTeamName, teamType: "club" });
  if (nationalTeamId > 0 && nationalTeamId !== clubTeamId) {
    sources.push({ teamId: nationalTeamId, teamName: nationalTeamName, teamType: "national" });
  }

  for (const source of sources) {
    if (additions.length >= ENRICH_LIMIT) break;
    let fixtures: any[] = [];
    try {
      fixtures = await getRecentFinishedFixtures(source.teamId, 12);
    } catch (error) {
      console.error("Completed match archive fixture lookup failed:", error);
      continue;
    }

    for (const fixture of fixtures) {
      if (additions.length >= ENRICH_LIMIT) break;
      const id = Number(fixture?.id ?? fixture?.event_id);
      if (!id || known.has(id) || !isFinalFixture(fixture)) continue;
      try {
        const record = await enrichFixture(fixture, playerId, source.teamName, source.teamType);
        if (isIndexableMatch(record)) {
          additions.push(compactMatchRecord(record));
          known.add(record.id);
        }
      } catch (error) {
        console.error("Completed match archive enrichment failed:", error);
      }
    }
  }

  return mergeMatchRecords([...archived, ...additions]).slice(0, ARCHIVE_LIMIT);
}
