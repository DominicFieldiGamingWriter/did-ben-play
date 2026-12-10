export type LineupRole = "starting" | "substitute" | "unknown";
export type PlayerCurrentStatus = "started" | "subbed_on" | "subbed_off" | "sent_off" | "not_playing" | "unknown";

function normaliseTrackedPlayerName(value: any): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function incidentBelongsToPlayer(
  playerId: number,
  playerName: string,
  candidateId: any,
  candidateName: any
): boolean {
  const numericCandidateId = Number(candidateId);
  if (Number.isFinite(numericCandidateId) && numericCandidateId > 0 && numericCandidateId === playerId) {
    return true;
  }
  const trackedName = normaliseTrackedPlayerName(playerName);
  const incidentName = normaliseTrackedPlayerName(candidateName);
  return trackedName !== "" && incidentName !== "" && incidentName === trackedName;
}

export function buildConfirmedLiveLineupEvidence(playerId: number, fixtureId: number, selectionStatus: any) {
  const selectionMatchesFixture = Number(selectionStatus?.lineup_fixture_id) === Number(fixtureId);
  const selectionType = String(selectionStatus?.status ?? selectionStatus?.type ?? "").trim().toLowerCase();
  const confirmedTypes = new Set(["confirmed_start", "confirmed_bench", "confirmed_not_in_squad"]);
  const confirmed = Number.isSafeInteger(Number(playerId)) && Number(playerId) > 0 &&
    selectionMatchesFixture && confirmedTypes.has(selectionType);
  const lineups: any[] = [];

  if (confirmed && selectionType === "confirmed_start") {
    lineups.push({ starting_xi: [{ id: playerId, player: { id: playerId }, is_starter: true }] });
  } else if (confirmed && selectionType === "confirmed_bench") {
    lineups.push({ substitutes: [{ id: playerId, player: { id: playerId }, is_substitute: true }] });
  }

  return {
    lineups,
    lineupData: { status: confirmed ? "confirmed" as const : "unavailable" as const, lineups },
    selectionType: confirmed ? selectionType : null
  };
}

export function hasCompletedAppearanceEvidence(evidence: {
  lineupRole: LineupRole;
  minutesPlayed: number | null;
  subbedOn?: boolean;
  subbedOff?: boolean;
  sentOff?: boolean;
}): boolean {
  return evidence.subbedOn === true ||
    evidence.subbedOff === true ||
    evidence.sentOff === true ||
    evidence.lineupRole === "starting" ||
    (typeof evidence.minutesPlayed === "number" &&
      Number.isFinite(evidence.minutesPlayed) &&
      evidence.minutesPlayed > 0);
}

export function shouldPreservePriorCompletedAppearance(
  previousStatus: any,
  currentEvidence: { lineupConfirmed: boolean; hasAppearanceEvidence: boolean }
): boolean {
  return previousStatus?.played === true &&
    currentEvidence.lineupConfirmed !== true &&
    currentEvidence.hasAppearanceEvidence !== true;
}

export function resolveLivePlayerCurrentStatus(evidence: {
  lineupRole: LineupRole;
  minutesPlayed: number | null;
  redCardMinute?: number | null;
  subbedOffMinute?: number | null;
  subbedOnMinute?: number | null;
  unusedSubstitute?: boolean;
  lineupsConfirmed?: boolean;
  playerListed?: boolean;
}): { currentStatus: PlayerCurrentStatus; currentStatusMinute: number | null } {
  // Explicit match incidents override the pre-match team sheet and player statistics.
  if (evidence.redCardMinute !== null && evidence.redCardMinute !== undefined) {
    return { currentStatus: "sent_off", currentStatusMinute: evidence.redCardMinute };
  }
  if (evidence.subbedOffMinute !== null && evidence.subbedOffMinute !== undefined) {
    return { currentStatus: "subbed_off", currentStatusMinute: evidence.subbedOffMinute };
  }
  if (evidence.subbedOnMinute !== null && evidence.subbedOnMinute !== undefined) {
    return { currentStatus: "subbed_on", currentStatusMinute: evidence.subbedOnMinute };
  }
  // A confirmed XI is enough to identify a starter when the live stats feed is late.
  if (evidence.lineupRole === "starting") {
    return { currentStatus: "started", currentStatusMinute: null };
  }
  if (evidence.lineupRole === "substitute" || evidence.unusedSubstitute) {
    return {
      currentStatus: evidence.minutesPlayed !== null && evidence.minutesPlayed > 0 ? "subbed_on" : "not_playing",
      currentStatusMinute: null
    };
  }
  if (evidence.lineupsConfirmed) {
    return { currentStatus: evidence.playerListed ? "unknown" : "not_playing", currentStatusMinute: null };
  }
  return { currentStatus: "unknown", currentStatusMinute: null };
}
