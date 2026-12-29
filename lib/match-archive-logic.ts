import type { MatchRecord } from "./match-record";

export type TeamSource = {
  teamId: number;
  teamName: string;
  teamType: "club" | "previous_club" | "national";
};

function positiveId(value: any): number {
  const id = Number(value?.id ?? value?.team_id ?? value);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

function teamNameOf(value: any): string {
  return String(value?.name ?? value?.team_name ?? value ?? "").trim();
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

function lineupEntries(lineups: any): any[] {
  if (Array.isArray(lineups?.lineups)) {
    return lineups.lineups.flatMap((entry: any) => Array.isArray(entry?.lineups) ? entry.lineups : [entry]);
  }
  if (Array.isArray(lineups)) return lineups;
  return lineups ? [lineups] : [];
}

function playerInList(list: any, playerId: number): boolean {
  return Array.isArray(list) && list.some((player: any) => Number(player?.player?.id ?? player?.id ?? player?.player_id) === playerId);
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

export function classifyAppearance(lineups: any, playerStats: any[], incidents: any[], playerId: number) {
  let listed = false;
  let started = false;
  let absence = "";

  for (const entry of lineupEntries(lineups)) {
    const starters = entry?.starting_xi ?? entry?.startXI ?? entry?.players ?? entry?.lineup ?? [];
    const substitutes = entry?.substitutes ?? entry?.bench ?? [];
    const missing = entry?.missing_players ?? entry?.sidelined ?? entry?.unavailable ?? [];
    if (playerInList(starters, playerId)) {
      listed = true;
      started = true;
    }
    if (playerInList(substitutes, playerId)) listed = true;
    const missingHit = Array.isArray(missing)
      ? missing.find((player: any) => Number(player?.player?.id ?? player?.id ?? player?.player_id) === playerId)
      : null;
    if (missingHit) {
      absence = String(missingHit?.reason ?? missingHit?.type ?? missingHit?.status ?? missingHit?.injury ?? "").toLowerCase();
    }
  }

  const subbedOn = incidents.some((incident) => incident?.type === "substitution" && Number(incident?.player_in_id ?? incident?.player_in?.id) === playerId);
  const minutes = minutesFromStats(playerStats, playerId);
  const played = started || subbedOn || (minutes !== null && minutes > 0);

  if (played) {
    return {
      listed: true,
      started: started && !subbedOn ? true : started,
      played: true,
      minutes,
      type: started && !subbedOn ? "started" : "substitute",
      summary: started && !subbedOn
        ? `Started. Played ${minutes ?? "some"} mins.`
        : `Didn't start. Subbed on. Played ${minutes ?? "some"} mins.`
    };
  }

  if (absence.includes("injur")) {
    return { listed: false, started: false, played: false, minutes: 0, type: "injured", summary: "Injured." };
  }
  if (absence.includes("suspend")) {
    return { listed: false, started: false, played: false, minutes: 0, type: "suspended", summary: "Suspended." };
  }
  if (listed) {
    return { listed: true, started: false, played: false, minutes: 0, type: "unused_substitute", summary: "Didn't start. Didn't come on." };
  }
  return { listed: false, started: false, played: false, minutes: 0, type: "not_selected", summary: "Not in the squad." };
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
