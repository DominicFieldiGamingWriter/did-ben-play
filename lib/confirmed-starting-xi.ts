export type ConfirmedLineupPlayer = {
  id: number | null;
  name: string;
};

export type ConfirmedStartingXI = {
  startingXI: ConfirmedLineupPlayer[];
  playerRole: "starting" | "substitute" | "not_in_squad";
};

type SideHint = "home" | "away" | null;

function positiveId(value: any): number | null {
  const candidate = value && typeof value === "object"
    ? value.id ?? value.team_id ?? value.player_id
    : value;
  const id = Number(candidate);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function normaliseName(value: any): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isObject(value: any): value is Record<string, any> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function isConfirmedLineup(lineupData: any, entries: any[]): boolean {
  const statuses = [
    lineupData?.status,
    lineupData?.lineup_status,
    ...entries.flatMap(entry => [entry?.status, entry?.lineup_status])
  ];

  return statuses.some(value => {
    const status = String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    return ["confirmed", "official", "published", "complete", "completed", "finalized", "lineupsconfirmed"].includes(status);
  });
}

function collectTeamSides(root: any): Array<{ node: any; side: SideHint }> {
  const found: Array<{ node: any; side: SideHint }> = [];

  function walk(node: any, side: SideHint = null) {
    if (!node || typeof node !== "object") return;

    if (Array.isArray(node)) {
      for (const item of node) walk(item, side);
      return;
    }

    if (Array.isArray(node.players) && Array.isArray(node.substitutes)) {
      found.push({ node, side });
      return;
    }

    for (const [key, child] of Object.entries(node)) {
      if (!child || typeof child !== "object") continue;
      const normalisedKey = key.toLowerCase().replace(/[^a-z]/g, "");
      const childSide: SideHint = normalisedKey.includes("home")
        ? "home"
        : normalisedKey.includes("away")
          ? "away"
          : side;
      walk(child, childSide);
    }
  }

  walk(root);
  return found;
}

function sideTeamId(node: any): number | null {
  return positiveId(
    node?.team_id ??
    node?.teamId ??
    node?.team?.id ??
    node?.team?.team_id ??
    node?.team?.teamId
  );
}

function sideTeamName(node: any): string {
  return String(
    node?.team?.name ??
    node?.team?.team_name ??
    node?.team_name ??
    node?.teamName ??
    ""
  ).trim();
}

function playerFromEntry(entry: any): ConfirmedLineupPlayer | null {
  if (!isObject(entry)) return null;

  const name = String(
    entry?.player?.name ??
    entry?.player?.full_name ??
    entry?.player?.display_name ??
    entry?.name ??
    entry?.player_name ??
    entry?.full_name ??
    entry?.fullName ??
    entry?.display_name ??
    ""
  ).trim();

  if (!name) return null;

  const id = positiveId(
    entry?.player?.id ??
    entry?.player?.player_id ??
    entry?.player_id ??
    entry?.PlayerID ??
    entry?.id
  );

  return { id, name };
}

function uniqueNamedPlayers(entries: any[]): ConfirmedLineupPlayer[] {
  const unique = new Map<string, ConfirmedLineupPlayer>();

  for (const entry of entries) {
    const player = playerFromEntry(entry);
    if (!player) continue;

    const key = player.id !== null
      ? `id:${player.id}`
      : `name:${normaliseName(player.name)}`;

    if (!unique.has(key)) unique.set(key, player);
  }

  return [...unique.values()];
}

/**
 * Only returns a lineup when the provider confirms it, the tracked side can
 * be identified from the fixture, and eleven named starters are available.
 * Predicted, partial or ambiguous data deliberately returns null.
 */
export function extractConfirmedStartingXI(
  lineupData: any,
  fixture: any,
  trackedPlayerId: number,
  trackedPlayerName = ""
): ConfirmedStartingXI | null {
  if (!isObject(lineupData) || !isObject(fixture)) return null;

  const entries = Array.isArray(lineupData.lineups)
    ? lineupData.lineups
    : [lineupData];

  if (!isConfirmedLineup(lineupData, entries)) return null;

  const trackedTeamId = positiveId(
    fixture?.tracked_team_id ??
    fixture?.team_id ??
    fixture?.tracked_team?.id
  );
  const trackedTeamName = normaliseName(
    fixture?.tracked_team_name ??
    fixture?.team_name ??
    fixture?.tracked_team?.name
  );

  if (trackedTeamId === null && !trackedTeamName) return null;

  const homeTeamId = positiveId(
    fixture?.home_team_id ?? fixture?.home?.id ?? fixture?.home_team?.id
  );
  const awayTeamId = positiveId(
    fixture?.away_team_id ?? fixture?.away?.id ?? fixture?.away_team?.id
  );

  const candidates = entries.flatMap(entry => {
    const root = isObject(entry?.lineups) ? entry.lineups : entry;
    return collectTeamSides(root);
  });

  const matchingSides = candidates.filter(({ node, side }) => {
    const candidateId = sideTeamId(node);
    if (candidateId !== null) return candidateId === trackedTeamId;

    if (side === "home" && trackedTeamId !== null && homeTeamId !== null) {
      return trackedTeamId === homeTeamId;
    }

    if (side === "away" && trackedTeamId !== null && awayTeamId !== null) {
      return trackedTeamId === awayTeamId;
    }

    const candidateName = normaliseName(sideTeamName(node));
    return Boolean(candidateName && trackedTeamName && candidateName === trackedTeamName);
  });

  if (matchingSides.length !== 1) return null;

  const side = matchingSides[0].node;
  const startingXI = uniqueNamedPlayers(side.players);
  if (startingXI.length !== 11) return null;

  const substitutes = uniqueNamedPlayers(side.substitutes);
  const playerId = positiveId(trackedPlayerId);
  const targetName = normaliseName(trackedPlayerName);

  const matchesTrackedPlayer = (player: ConfirmedLineupPlayer) =>
    (playerId !== null && player.id === playerId) ||
    (targetName !== "" && normaliseName(player.name) === targetName);

  const playerRole = startingXI.some(matchesTrackedPlayer)
    ? "starting"
    : substitutes.some(matchesTrackedPlayer)
      ? "substitute"
      : "not_in_squad";

  return { startingXI, playerRole };
}
