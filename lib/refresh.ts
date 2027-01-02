import {
  findTeam,
  getPlayer,
  getTeamById,
  getTeamSquad,
  getTeamFixtures,
  getTeamFixturesByName,
  getLineups,
  getFixturePlayerStats,
  getFixtureIncidents,
  getBsdEventsForDiagnostics
} from "./bsd";

import {
  getSupabaseAdmin
} from "./supabase";
import { assertBsdApiCircuitClosed } from "./bsd-circuit-breaker";
import { buildConfirmedLiveLineupEvidence, hasCompletedAppearanceEvidence, incidentBelongsToPlayer, resolveLivePlayerCurrentStatus, shouldPreservePriorCompletedAppearance } from "./live-player-status";
import { extractConfirmedStartingXI } from "./confirmed-starting-xi";
import { applyCanonicalLiveStatus, createPostMatchRefreshMonitor, getFixtureKickoff, getFixtureLifecycleState, isAwaitingFinalStatus, isFinalFixture, isSameFixtureInstance, isSelectionForFixtureInstance, normaliseFixtureStatus } from "./fixture-lifecycle";
import { isNewConfirmedFixture } from "./facebook-post";
import { publishBenFacebookMatchResult } from "./facebook";
import { buildCompletedMatchArchive } from "./match-archive";
import { mergeRefreshWrite } from "./player-page-write";
import { resolvePlayerOddsForRefresh } from "./propline";

function responseArray(
  data: any
): any[] {
  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.results)) {
    return data.results;
  }

  if (Array.isArray(data?.data)) {
    return data.data;
  }

  if (Array.isArray(data?.fixtures)) {
    return data.fixtures;
  }

  if (Array.isArray(data?.events)) {
    return data.events;
  }

  if (Array.isArray(data?.incidents)) {
    return data.incidents;
  }

  return [];
}

function isConfirmedLineupData(value: any): boolean {
  const entries = Array.isArray(value?.lineups) ? value.lineups : [];
  const statuses = [
    value?.status,
    value?.lineup_status,
    ...entries.flatMap((entry: any) => [
      entry?.status,
      entry?.lineup_status
    ])
  ];
  return statuses.some((item: any) => {
    const status = String(item ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    return ["confirmed", "official", "published", "complete", "completed", "finalized", "lineupsconfirmed"].includes(status);
  });
}

function getId(
  value: any
): number | null {
  if (
    typeof value === "number"
  ) {
    return Number.isFinite(value) &&
      value > 0
      ? value
      : null;
  }

  if (
    typeof value === "string" &&
    value.trim()
  ) {
    const id =
      Number(value);

    return Number.isFinite(id) &&
      id > 0
      ? id
      : null;
  }

  if (
    !value ||
    typeof value !== "object"
  ) {
    return null;
  }

  const candidates = [
    value.id,
    value.player_id,
    value.player?.id,
    value.player?.player_id
  ];

  for (
    const candidate of candidates
  ) {
    const id =
      Number(candidate);

    if (
      Number.isFinite(id) &&
      id > 0
    ) {
      return id;
    }
  }

  return null;
}

function getName(
  value: any
): string {
  if (
    typeof value === "string"
  ) {
    return value.trim();
  }

  if (
    !value ||
    typeof value !== "object"
  ) {
    return "";
  }

  const candidates = [
    value.name,
    value.player_name,
    value.full_name,
    value.player?.name,
    value.player?.full_name
  ];

  for (
    const candidate of candidates
  ) {
    if (
      typeof candidate === "string" &&
      candidate.trim()
    ) {
      return candidate.trim();
    }
  }

  return "";
}

function playerMatchesId(
  value: any,
  playerId: number
): boolean {
  if (
    typeof value === "number" ||
    (typeof value === "string" && value.trim())
  ) {
    return getId(value) === playerId;
  }

  if (!value || typeof value !== "object") {
    return false;
  }

  // A lineup row can have its own record id as well as a player_id.
  // Check every player identifier rather than stopping at the first id.
  const candidates = [
    value.id,
    value.player_id,
    value.player?.id,
    value.player?.player_id
  ];

  return candidates.some(
    (candidate) => getId(candidate) === playerId
  );
}

function findPlayerRecord(
  value: any,
  playerId: number
): any | null {
  if (value === null || value === undefined) {
    return null;
  }

  // Some BSD lineup arrays contain bare player IDs rather than objects.
  if (
    typeof value === "number" ||
    typeof value === "string"
  ) {
    return playerMatchesId(value, playerId)
      ? { id: playerId }
      : null;
  }

  if (typeof value !== "object") {
    return null;
  }

  if (Array.isArray(value)) {
    for (
      const item of value
    ) {
      const found =
        findPlayerRecord(
          item,
          playerId
        );

      if (found) {
        return found;
      }
    }

    return null;
  }

  if (
    playerMatchesId(
      value,
      playerId
    )
  ) {
    return value;
  }

  for (
    const child of Object.values(
      value
    )
  ) {
    if (
      child &&
      typeof child === "object"
    ) {
      const found =
        findPlayerRecord(
          child,
          playerId
        );

      if (found) {
        return found;
      }
    }
  }

  return null;
}

function hasPlayer(
  value: any,
  playerId: number
): boolean {
  return Boolean(
    findPlayerRecord(
      value,
      playerId
    )
  );
}

function isTruthyFlag(
  value: any
): boolean {
  if (
    value === true ||
    value === 1
  ) {
    return true;
  }

  if (
    typeof value === "string"
  ) {
    const normalised =
      value
        .trim()
        .toLowerCase();

    return (
      normalised === "true" ||
      normalised === "yes" ||
      normalised === "y" ||
      normalised === "1" ||
      normalised === "starter" ||
      normalised === "starting" ||
      normalised === "substitute" ||
      normalised === "bench"
    );
  }

  return false;
}

function lineupRoleFromValue(
  value: any,
  playerId: number,
  context = ""
):
  | "starting"
  | "substitute"
  | "unknown" {
  let foundStarting = false;
  let foundSubstitute = false;

  function walk(
    node: any,
    currentContext: string
  ) {
    if (
      node === null ||
      node === undefined ||
      foundStarting
    ) {
      return;
    }

    if (Array.isArray(node)) {
      for (const item of node) {
        walk(item, currentContext);

        if (foundStarting) {
          return;
        }
      }

      return;
    }

    if (typeof node !== "object") {
      // BSD may represent a confirmed XI/bench entry as a bare numeric ID.
      if (
        (typeof node === "number" || typeof node === "string") &&
        getId(node) === playerId
      ) {
        if (currentContext === "starting") {
          foundStarting = true;
        } else if (currentContext === "substitute") {
          foundSubstitute = true;
        }
      }
      return;
    }

    if (playerMatchesId(node, playerId)) {
      const explicitRole =
        String(
          node.role ??
          node.position_type ??
          node.lineup_role ??
          node.selection_status ??
          node.player_status ??
          node.status_name ??
          ""
        )
          .trim()
          .toLowerCase();

      if (
        explicitRole.includes("start") ||
        explicitRole === "xi" ||
        explicitRole === "startingxi"
      ) {
        foundStarting = true;
        return;
      }

      if (
        explicitRole.includes("sub") ||
        explicitRole.includes("bench")
      ) {
        foundSubstitute = true;
      }

      const substituteFlags = [
        node.is_substitute,
        node.substitute,
        node.on_bench,
        node.bench,
        node.is_bench
      ];

      if (substituteFlags.some(isTruthyFlag)) {
        foundSubstitute = true;
      }

      const starterFlags = [
        node.is_starter,
        node.starter,
        node.starting,
        node.in_starting_xi,
        node.starting_xi,
        node.is_starting
      ];

      if (starterFlags.some(isTruthyFlag)) {
        foundStarting = true;
        return;
      }

      if (currentContext === "starting") {
        foundStarting = true;
        return;
      }

      if (currentContext === "substitute") {
        foundSubstitute = true;
      }
    }

    for (const [key, child] of Object.entries(node)) {
      if (
        !child ||
        typeof child !== "object"
      ) {
        continue;
      }

      const lowerKey =
        key
          .toLowerCase()
          .replace(/[-_ ]/g, "");

      let childContext =
        currentContext;

      if (
        lowerKey.includes("starter") ||
        lowerKey.includes("starting") ||
        lowerKey === "xi" ||
        lowerKey === "startingxi"
      ) {
        childContext = "starting";
      } else if (
        lowerKey.includes("substitute") ||
        lowerKey.includes("bench") ||
        lowerKey === "subs" ||
        lowerKey === "substitutes"
      ) {
        childContext = "substitute";
      }

      walk(child, childContext);

      if (foundStarting) {
        return;
      }
    }
  }

  walk(value, context);

  if (foundStarting) {
    return "starting";
  }

  if (foundSubstitute) {
    return "substitute";
  }

  return "unknown";
}


function playerStatsMinutes(
  playerId: number,
  playerStats: any[]
): number | null {
  const playerRecord =
    findPlayerRecord(
      playerStats,
      playerId
    );

  if (!playerRecord) {
    return null;
  }

  const candidates = [
    playerRecord?.minutes,
    playerRecord?.minutes_played,
    playerRecord?.played_minutes,
    playerRecord?.min,
    playerRecord?.games?.minutes,
    playerRecord?.stats?.minutes,
    playerRecord?.statistics?.minutes,
    playerRecord?.statistics?.[0]?.minutes
  ];

  for (
    const candidate of candidates
  ) {
    const minutes =
      Number(candidate);

    if (
      Number.isFinite(minutes) &&
      minutes > 0 &&
      minutes <= 130
    ) {
      return minutes;
    }
  }

  return null;
}

function playerPlayed(
  playerId: number,
  playerName: string,
  lineups: any[],
  playerStats: any[],
  incidents: any[]
) {
  const lineupRole = lineupRoleFromValue(lineups, playerId);
  const subbedOn = incidents.some(
    (incident: any) =>
      getIncidentType(incident) === "substitution" &&
      resolveIncidentPlayerId(incident, "player_in") === playerId
  );
  const subbedOff = incidents.some(
    (incident: any) =>
      getIncidentType(incident) === "substitution" &&
      resolveIncidentPlayerId(incident, "player_out") === playerId
  );
  const sentOff = incidents.some((incident: any) => {
    if (!isRedCardIncident(incident)) return false;
    const incidentPlayerId = resolveIncidentPlayerId(incident, "player");
    const incidentPlayerName = incident?.player_name ?? getName(incident?.player) ?? incident?.player;
    return incidentBelongsToPlayer(playerId, playerName, incidentPlayerId, incidentPlayerName);
  });

  const minutes = playerStatsMinutes(playerId, playerStats);
  if (hasCompletedAppearanceEvidence({
    lineupRole,
    minutesPlayed: minutes,
    subbedOn,
    subbedOff,
    sentOff
  })) {
    return {
      played: true,
      type: "played",
      label: "Played"
    };
  }

  if (lineupRole === "substitute") {
    return {
      played: false,
      type: "unused_substitute",
      label: "Did not play"
    };
  }

  const target = playerName.trim().toLowerCase();
  const text = JSON.stringify(lineups ?? []).toLowerCase();
  if (target && text.includes(target)) {
    return {
      played: true,
      type: "played",
      label: "Played"
    };
  }

  return {
    played: false,
    type: "not_selected",
    label: "Did not play"
  };
}

function getMinute(
  value: any
): number | null {
  const candidates = [
    value?.minute,
    value?.min,
    value?.event_minute,
    value?.minute_value,
    value?.time?.minute
  ];

  for (
    const candidate of candidates
  ) {
    if (
      candidate === null ||
      candidate === undefined ||
      candidate === ""
    ) {
      continue;
    }

    const minute =
      Number(candidate);

    if (
      Number.isFinite(minute) &&
      minute >= 0
    ) {
      return minute;
    }
  }

  return null;
}

function getIncidentType(
  value: any
): string {
  return String(
    value?.type ??
    value?.event_type ??
    value?.incident_type ??
    value?.action_type ??
    value?.kind ??
    value?.event ??
    ""
  )
    .trim()
    .toLowerCase();
}

function isRedCardIncident(
  incident: any
): boolean {
  const signal = [
    getIncidentType(incident),
    incident?.card_type,
    incident?.subtype,
    incident?.type_name,
    incident?.description,
    incident?.label
  ]
    .map((value) => String(value ?? "").trim().toLowerCase())
    .filter(Boolean)
    .join(" ")
    .replace(/[^a-z0-9]+/g, " ");

  return (
    /\bred\b/.test(signal) ||
    /\bred\s+card\b/.test(signal) ||
    /\bredcard\b/.test(signal) ||
    /\bsecond\s+yellow\b/.test(signal) ||
    /\bsecondyellow\b/.test(signal) ||
    /\byellow\s+red\b/.test(signal) ||
    /\byellowred\b/.test(signal) ||
    /\bdismiss(?:al|ed)?\b/.test(signal) ||
    /\bsent\s+off\b/.test(signal)
  );
}

function resolveIncidentPlayerId(
  incident: any,
  field: string
): number | null {
  const direct =
    getId(
      incident?.[field]
    );

  if (
    direct !== null
  ) {
    return direct;
  }

  return getId(
    incident?.[
      `${field}_id`
    ]
  );
}

function getAssistId(
  incident: any
): number | null {
  const candidates = [
    incident?.assist_id,
    incident?.assist_player_id,
    incident?.assistant_id,
    incident?.assist?.id,
    incident?.assist,
    incident?.assistant
  ];

  for (
    const candidate of candidates
  ) {
    const id =
      getId(candidate);

    if (
      id !== null
    ) {
      return id;
    }
  }

  return null;
}

async function resolvePlayerName(
  playerId: number | null,
  directValue: any,
  cache: Map<number, string>
): Promise<string> {
  const directName =
    getName(
      directValue
    );

  const looksLikeOwnGoalMarker =
    /\(\s*og\s*\)/i.test(
      directName
    );

  if (
    directName &&
    !looksLikeOwnGoalMarker
  ) {
    return directName;
  }

  if (
    playerId === null
  ) {
    return "";
  }

  if (
    cache.has(playerId)
  ) {
    return (
      cache.get(
        playerId
      ) ??
      ""
    );
  }

  try {
    const player =
      await getPlayer(
        playerId
      );

    const name =
      getName(
        player
      );

    if (name) {
      cache.set(
        playerId,
        name
      );
    }

    return name;
  } catch {
    return "";
  }
}

function isOwnGoal(
  incident: any
): boolean {
  const values = [
    incident?.goal_type,
    incident?.goalType,
    incident?.goal?.type,
    incident?.goal?.goal_type,
    incident?.subtype,
    incident?.type_name
  ];

  return values.some(
    (value: any) =>
      String(
        value ??
        ""
      )
        .trim()
        .toLowerCase()
        .replace(
          /[-_ ]/g,
          ""
        )
        .includes("owngoal")
  );
}

export async function normaliseIncidents(
  incidents: any[]
) {
  const cache =
    new Map<
      number,
      string
    >();

  const normalised =
    await Promise.all(
      incidents.map(
        async (
          incident
        ) => {
          const type =
            getIncidentType(
              incident
            );

          const minute =
            getMinute(
              incident
            );

          const playerId =
            resolveIncidentPlayerId(
              incident,
              "player"
            );

          const playerInId =
            resolveIncidentPlayerId(
              incident,
              "player_in"
            );

          const playerOutId =
            resolveIncidentPlayerId(
              incident,
              "player_out"
            );

          const assistId =
            getAssistId(
              incident
            );

          const [
            playerName,
            playerInName,
            playerOutName,
            assistName
          ] =
            await Promise.all([
              resolvePlayerName(
                playerId,
                incident?.player,
                cache
              ),

              resolvePlayerName(
                playerInId,
                incident?.player_in,
                cache
              ),

              resolvePlayerName(
                playerOutId,
                incident?.player_out,
                cache
              ),

              resolvePlayerName(
                assistId,
                incident?.assist ??
                  incident?.assistant,
                cache
              )
            ]);

          return {
            type,
            minute,

            player_id:
              playerId,

            player_name:
              playerName,

            assist_id:
              assistId,

            assist_name:
              assistName,

            player_in_id:
              playerInId,

            player_in_name:
              playerInName,

            player_out_id:
              playerOutId,

            player_out_name:
              playerOutName,

            is_home:
              incident?.is_home ??
              null,

            card_type:
              incident?.card_type ??
              null,

            subtype:
              incident?.subtype ??
              null,

            type_name:
              incident?.type_name ??
              null,

            description:
              incident?.description ??
              incident?.label ??
              null,

            is_red_card:
              isRedCardIncident(incident),

            goal_type:
              incident?.goal_type ??
              null,

            is_own_goal:
              isOwnGoal(
                incident
              ),

            added_time:
              incident?.added_time ??
              null,

            length:
              incident?.length ??
              null
          };
        }
      )
    );

  normalised.sort(
    (
      a,
      b
    ) =>
      (a.minute ?? 9999) -
      (b.minute ?? 9999)
  );

  return normalised;
}

function finalMinute(
  incidents: any[]
): number {
  const periods =
    incidents
      .filter(
        (
          incident
        ) =>
          incident.type ===
          "period"
      )
      .map(
        (
          incident
        ) =>
          Number(
            incident.minute
          )
      )
      .filter(
        (
          minute
        ) =>
          Number.isFinite(
            minute
          )
      );

  if (
    periods.length
  ) {
    return Math.max(
      ...periods
    );
  }

  return 90;
}

function buildAppearanceDetails(
  playerId: number,
  playerName: string,
  playerStats: any[],
  incidents: any[],
  lastStatus: any,
  inSquad: boolean,
  bench: boolean
) {
  if (
    !lastStatus?.played
  ) {
    if (
      lastStatus?.type ===
      "unused_substitute"
    ) {
      return {
        minutes: null,
        bench,
        started: false,
        subbed_on_minute: null,
        subbed_off_minute: null,
        came_on_for: null,
        came_on_for_id: null,
        went_off_for: null,
        went_off_for_id: null,
        summary:
          "Didn't start. Didn't come on."
      };
    }

    if (
      !inSquad
    ) {
      return {
        minutes: null,
        bench,
        started: false,
        subbed_on_minute: null,
        subbed_off_minute: null,
        came_on_for: null,
        came_on_for_id: null,
        went_off_for: null,
        went_off_for_id: null,
        summary:
          "Not in the squad."
      };
    }

    const subbedOn =
      incidents.find(
        (
          incident
        ) =>
          incident.type ===
            "substitution" &&
          incident.player_in_id ===
            playerId
      ) ?? null;

    if (
      subbedOn
    ) {
      return {
        minutes: null,
        bench,
        started: false,
        subbed_on_minute:
          subbedOn.minute,
        subbed_off_minute:
          null,
        came_on_for:
          subbedOn.player_out_name ??
          null,
        came_on_for_id:
          subbedOn.player_out_id ??
          null,
        went_off_for:
          null,
        went_off_for_id:
          null,
        summary:
          "Didn't start. Subbed on."
      };
    }

    return {
      minutes: null,
      bench,
      started: false,
      subbed_on_minute:
        null,
      subbed_off_minute:
        null,
      came_on_for:
        null,
      came_on_for_id:
        null,
      went_off_for:
        null,
      went_off_for_id:
        null,
      summary:
        "Didn't start. Didn't come on."
    };
  }

  const substitutions =
    incidents.filter(
      (
        incident
      ) =>
        incident.type ===
        "substitution"
    );

  const subbedOnIncident =
    substitutions.find(
      (
        incident
      ) =>
        incident.player_in_id ===
        playerId
    ) ?? null;

  const subbedOffIncident =
    substitutions.find(
      (
        incident
      ) =>
        incident.player_out_id ===
        playerId
    ) ?? null;

  const subbedOn =
    subbedOnIncident?.minute ??
    null;

  const subbedOff =
    subbedOffIncident?.minute ??
    null;

  // A dismissal ends the player's appearance just
  // like being substituted off. Keep the actual
  // substitution field separate for accurate display.
  const normalisePlayerName = (value: any) =>
    String(value ?? "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .replace(/\s+/g, " ");

  const playerNameKey =
    normalisePlayerName(playerName);

  const redCardIncident =
    incidents.find((incident: any) => {
      const samePlayer = incidentBelongsToPlayer(
        playerId,
        playerName,
        incident?.player_id,
        incident?.player_name
      );

      return (
        (incident?.is_red_card === true ||
          isRedCardIncident(incident)) &&
        samePlayer &&
        incident?.minute !== null &&
        incident?.minute !== undefined
      );
    }) ?? null;

  const sentOffMinute =
    redCardIncident?.minute ?? null;

  // If both a dismissal and a substitution incident exist,
  // the earliest event ends the player's appearance.
  const appearanceEndCandidates = [
    subbedOff,
    sentOffMinute
  ].filter(
    (minute: any) =>
      minute !== null &&
      minute !== undefined &&
      Number.isFinite(Number(minute))
  ).map(Number);

  const appearanceEndMinute =
    appearanceEndCandidates.length > 0
      ? Math.min(...appearanceEndCandidates)
      : null;

  const sentOff =
    sentOffMinute !== null &&
    (subbedOff === null ||
      sentOffMinute <= subbedOff);

  const started =
    subbedOn === null;

  let minutes:
    | number
    | null = null;

  if (
    started &&
    appearanceEndMinute !== null
  ) {
    minutes =
      appearanceEndMinute;
  }

  if (
    subbedOn !== null &&
    appearanceEndMinute !== null
  ) {
    minutes =
      Math.max(
        0,
        appearanceEndMinute -
          subbedOn
      );
  }

  if (
    subbedOn !== null &&
    appearanceEndMinute === null
  ) {
    minutes =
      Math.max(
        0,
        finalMinute(
          incidents
        ) -
          subbedOn
      );
  }

  if (
    minutes === null
  ) {
    const playerRecord =
      findPlayerRecord(
        playerStats,
        playerId
      );

    const candidates = [
      playerRecord?.minutes,
      playerRecord?.minutes_played,
      playerRecord?.played_minutes,
      playerRecord?.min,
      playerRecord?.games?.minutes,
      playerRecord?.stats?.minutes,
      playerRecord?.statistics?.minutes,
      playerRecord?.statistics?.[0]?.minutes
    ];

    for (
      const candidate of candidates
    ) {
      const number =
        Number(candidate);

      if (
        Number.isFinite(
          number
        ) &&
        number > 0 &&
        number <= 130
      ) {
        minutes =
          number;
        break;
      }
    }
  }

  if (
    minutes === null &&
    started
  ) {
    minutes =
      finalMinute(
        incidents
      );
  }

  let summary =
    "Played.";

  if (sentOff) {
    summary =
      started
        ? `Started. Sent off. Played ${minutes ?? sentOffMinute} mins.`
        : `Didn't start. Subbed on. Sent off. Played ${minutes ?? 0} mins.`;
  } else if (
    started &&
    subbedOff !== null
  ) {
    summary =
      `Started. Subbed off. Played ${minutes ?? subbedOff} mins.`;
  } else if (
    started
  ) {
    summary =
      `Started. Played ${minutes ?? finalMinute(incidents)} mins.`;
  } else if (
    subbedOn !== null
  ) {
    summary =
      minutes !== null
        ? `Didn't start. Subbed on. Played ${minutes} mins.`
        : "Didn't start. Subbed on.";
  }

  return {
    minutes,
    bench,
    started,
    subbed_on_minute:
      subbedOn,
    subbed_off_minute:
      subbedOff,
    came_on_for:
      subbedOnIncident
        ?.player_out_name ??
      null,
    came_on_for_id:
      subbedOnIncident
        ?.player_out_id ??
      null,
    went_off_for:
      subbedOffIncident
        ?.player_in_name ??
      null,
    went_off_for_id:
      subbedOffIncident
        ?.player_in_id ??
      null,
    sent_off_minute:
      sentOffMinute,
    summary
  };
}

function getAvailabilityStatus(
  squadPlayer: any
) {
  const availability =
    String(
      squadPlayer?.availability ??
        ""
    ).trim().toLowerCase();

  const reason =
    squadPlayer?.injury_type ??
    "";

  if (
    availability ===
      "injured" ||
    availability ===
      "suspended"
  ) {
    return {
      status:
        "definitely_out",
      type:
        availability,
      phase:
        "availability",
      tone:
        "negative",
      label:
        "Definitely out",
      reason:
        reason ||
        (availability ===
        "suspended"
          ? "Suspended"
          : "Listed as injured")
    };
  }

  if (
    availability ===
    "doubtful"
  ) {
    return {
      status:
        "unlikely_to_play",
      type:
        "doubtful",
      phase:
        "availability",
      tone:
        "warning",
      label:
        "Unlikely to play",
      reason:
        reason ||
        "Listed as doubtful"
    };
  }

  return {
    status:
      "likely_available",
    type:
      "likely_available",
    phase:
      "availability",
    tone:
      "positive",
    label:
      "Ben is likely available",
    reason:
      "Ben is not currently listed as injured, doubtful or suspended."
  };
}


function minutesToKickoff(
  fixture: any
): number | null {
  const timestamp =
    fixtureTimestamp(
      fixture
    );

  if (!timestamp) {
    return null;
  }

  return (
    timestamp -
    Date.now()
  ) / 60000;
}

async function getUpcomingSelectionStatus(_fixture:any,_playerId:number,fallbackStatus:any){return fallbackStatus;}

function getTeamInfo(
  value: any
) {
  if (
    typeof value ===
    "string"
  ) {
    return {
      id: 0,
      name:
        value.trim() ||
        "Unknown"
    };
  }

  if (
    !value ||
    typeof value !==
      "object"
  ) {
    return {
      id: 0,
      name:
        "Unknown"
    };
  }

  const ids = [
    value.id,
    value.team_id,
    value.team?.id
  ];

  let id = 0;

  for (
    const candidate of ids
  ) {
    const number =
      Number(candidate);

    if (
      Number.isFinite(
        number
      ) &&
      number > 0
    ) {
      id =
        number;
      break;
    }
  }

  const names = [
    value.name,
    value.team_name,
    value.full_name,
    value.short_name,
    value.team?.name
  ];

  for (
    const candidate of names
  ) {
    if (
      typeof candidate ===
        "string" &&
      candidate.trim()
    ) {
      return {
        id,
        name:
          candidate.trim()
      };
    }
  }

  return {
    id,
    name:
      "Unknown"
  };
}

function normaliseFixture(
  fixture: any,
  teamId: number
) {
  const home =
    fixture?.home ??
    fixture?.home_team ??
    fixture?.homeTeam ??
    fixture?.teams?.home ??
    fixture?.participants?.home ??
    null;

  const away =
    fixture?.away ??
    fixture?.away_team ??
    fixture?.awayTeam ??
    fixture?.teams?.away ??
    fixture?.participants?.away ??
    null;

  const homeInfo =
    getTeamInfo(
      home
    );

  const awayInfo =
    getTeamInfo(
      away
    );

  const homeId =
    homeInfo.id ||
    Number(
      fixture?.home_team_id ??
      fixture?.home_id ??
      0
    );

  const awayId =
    awayInfo.id ||
    Number(
      fixture?.away_team_id ??
      fixture?.away_id ??
      0
    );

  const homeName =
    homeInfo.name !==
      "Unknown"
      ? homeInfo.name
      : (
          fixture?.home_team_name ??
          fixture?.home_name ??
          "Unknown"
        );

  const awayName =
    awayInfo.name !==
      "Unknown"
      ? awayInfo.name
      : (
          fixture?.away_team_name ??
          fixture?.away_name ??
          "Unknown"
        );

  const scoreHome =
    fixture?.score?.home ??
    fixture?.home_score ??
    fixture?.home_team_score ??
    null;

  const scoreAway =
    fixture?.score?.away ??
    fixture?.away_score ??
    fixture?.away_team_score ??
    null;

  const date =
    fixture?.time?.kickoff_at ??
    fixture?.time?.start_time ??
    fixture?.kickoff_at ??
    fixture?.kickoff ??
    fixture?.event_date ??
    fixture?.date ??
    fixture?.start_time ??
    null;

  const isHome =
    homeId === teamId;

  const isAway =
    awayId === teamId;

  return {
    ...fixture,

    date,

    home_team: {
      id:
        homeId,
      name:
        homeName
    },

    away_team: {
      id:
        awayId,
      name:
        awayName
    },

    home_score:
      scoreHome,

    away_score:
      scoreAway,

    opponent_name:
      isHome
        ? awayName
        : isAway
        ? homeName
        : "Unknown",

    opponent_id:
      isHome
        ? awayId ||
          null
        : isAway
        ? homeId ||
          null
        : null
  };
}

export async function buildLivePlayerStatus(
  playerId: number,
  playerName: string,
  live: any,
  preloaded?: { incidents?: any[]; playerStats?: any[]; selectionStatus?: any }
) {
  if (!live?.id) return null;

  try {
    const liveLineupEvidence = buildConfirmedLiveLineupEvidence(playerId, Number(live.id), preloaded?.selectionStatus);
    const lineups = liveLineupEvidence.lineups;
    const lineupData = liveLineupEvidence.lineupData;
    let incidents: any[] = [];
    let playerStats: any[] = [];
    let incidentsAvailable = false;
    if (preloaded && ("incidents" in preloaded || "playerStats" in preloaded)) {
      incidents = Array.isArray(preloaded.incidents) ? preloaded.incidents : [];
      incidentsAvailable = true;
      playerStats = Array.isArray(preloaded.playerStats) ? preloaded.playerStats : [];
    } else {
      const [incidentResult, playerStatsResult] = await Promise.allSettled([
        getFixtureIncidents(Number(live.id)), getFixturePlayerStats(Number(live.id))
      ]);
      incidents = incidentResult.status === "fulfilled" ? responseArray(incidentResult.value) : [];
      incidentsAvailable = incidentResult.status === "fulfilled";
      playerStats = playerStatsResult.status === "fulfilled" ? responseArray(playerStatsResult.value) : [];
    }

    const appearance = playerPlayed(
      playerId,
      playerName,
      lineups,
      playerStats,
      incidents
    );
    const lineupRole = lineupRoleFromValue(lineups, playerId);
    const substitutions = incidents.filter(
      (incident: any) => getIncidentType(incident) === "substitution"
    );

    const subbedOnIncident =
      substitutions.find(
        (incident: any) =>
          resolveIncidentPlayerId(incident, "player_in") === playerId
      ) ?? null;
    const subbedOffIncident =
      substitutions.find(
        (incident: any) =>
          resolveIncidentPlayerId(incident, "player_out") === playerId
      ) ?? null;

    const normalisePlayerName = (value: any) =>
      String(value ?? "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
        .replace(/\s+/g, " ");

    const playerNameKey = normalisePlayerName(playerName);
    const redCardIncident =
      incidents.find((incident: any) => {
        if (!isRedCardIncident(incident)) return false;

        const incidentPlayerId =
          resolveIncidentPlayerId(incident, "player");
        const incidentPlayerName =
          incident?.player_name ??
          incident?.player?.name ??
          incident?.player?.player_name ??
          (typeof incident?.player === "string" ? incident.player : "");
        const incidentNameKey =
          normalisePlayerName(incidentPlayerName);
        return (
          incidentPlayerId === playerId ||
          (
            playerNameKey !== "" &&
            incidentNameKey !== "" &&
            incidentNameKey === playerNameKey
          )
        );
      }) ?? null;

    const minutesPlayed = playerStatsMinutes(playerId, playerStats);
    const currentPlayerStatus = resolveLivePlayerCurrentStatus({
      lineupRole,
      minutesPlayed,
      redCardMinute: redCardIncident ? getMinute(redCardIncident) : null,
      subbedOffMinute: subbedOffIncident ? getMinute(subbedOffIncident) : null,
      subbedOnMinute: subbedOnIncident ? getMinute(subbedOnIncident) : null,
      unusedSubstitute: appearance.type === "unused_substitute",
      lineupsConfirmed: lineupData?.status === "confirmed",
      playerListed: hasPlayer(lineups.length > 0 ? lineups : lineupData, playerId)
    });
    const currentStatus = currentPlayerStatus.currentStatus;
    const currentStatusMinute = currentPlayerStatus.currentStatusMinute;

    const hasAppeared =
      appearance.played === true ||
      lineupRole === "starting" ||
      Boolean(subbedOnIncident) ||
      Boolean(subbedOffIncident) ||
      Boolean(redCardIncident);
    const lineupStatus = lineupData?.status ?? "unavailable";


    const matchesTrackedPlayer = (
      candidateId: number | null,
      candidateValue: any
    ) => {
      if (candidateId === playerId) {
        return true;
      }

      const candidateName = normalisePlayerName(
        getName(candidateValue) || candidateValue
      );

      return Boolean(
        playerNameKey &&
        candidateName &&
        candidateName === playerNameKey
      );
    };

    const goalIncidents = incidents.filter((incident: any) =>
      getIncidentType(incident).includes("goal")
    );

    const goalMinutes = goalIncidents
      .filter((incident: any) =>
        matchesTrackedPlayer(
          resolveIncidentPlayerId(incident, "player"),
          incident?.player ?? incident?.player_name
        )
      )
      .map((incident: any) => getMinute(incident))
      .filter((minute: number | null): minute is number => minute !== null)
      .sort((a: number, b: number) => a - b);

    const assistMinutes = goalIncidents
      .filter((incident: any) =>
        matchesTrackedPlayer(
          getAssistId(incident),
          incident?.assist ??
            incident?.assistant ??
            incident?.assist_name ??
            incident?.assistant_name
        )
      )
      .map((incident: any) => getMinute(incident))
      .filter((minute: number | null): minute is number => minute !== null)
      .sort((a: number, b: number) => a - b);

    const livePlayerEvents = {
      goal_minutes: goalMinutes,
      assist_minutes: assistMinutes,
      incidents_available: incidentsAvailable
    };

    if (hasAppeared) {
      return {
        status: "playing",
        role: "playing",
        current_status: currentStatus,
        current_status_minute: currentStatusMinute,
        lineup_status: lineupStatus,
        ...livePlayerEvents
      };
    }

    if (appearance.type === "unused_substitute") {
      return {
        status: "substitute",
        role: "substitute",
        current_status: currentStatus,
        current_status_minute: currentStatusMinute,
        lineup_status: lineupStatus,
        ...livePlayerEvents
      };
    }

    if (
      lineupData?.status === "confirmed" &&
      hasPlayer(lineups.length > 0 ? lineups : lineupData, playerId)
    ) {
      return {
        status: "unknown",
        role: "unknown",
        current_status: currentStatus,
        current_status_minute: currentStatusMinute,
        lineup_status: "confirmed",
        ...livePlayerEvents
      };
    }

    if (lineupData?.status === "confirmed") {
      return {
        status: "not_playing",
        role: "not_selected",
        current_status: "not_playing",
        current_status_minute: null,
        lineup_status: "confirmed",
        ...livePlayerEvents
      };
    }

    return {
      status: "unknown",
      role: "unknown",
      current_status: currentStatus,
      current_status_minute: currentStatusMinute,
      lineup_status: lineupStatus,
        ...livePlayerEvents
    };
  } catch {
    return {
      status: "unknown",
      role: "unknown",
      current_status: "unknown",
      current_status_minute: null,
      lineup_status: "unavailable",
      goal_minutes: [],
      assist_minutes: [],
      incidents_available: false
    };
  }
}


function playerTeamId(
  player: any
): number {
  const candidates = [
    player?.team_id,
    player?.team?.id,
    player?.current_team_id,
    player?.current_team?.id,
    player?.club_id,
    player?.club?.id
  ];

  for (const candidate of candidates) {
    const number = Number(candidate);

    if (
      Number.isFinite(number) &&
      number > 0
    ) {
      return number;
    }
  }

  return 0;
}

function playerTeamName(
  player: any
): string {
  const candidates = [
    player?.team?.name,
    player?.team_name,
    player?.current_team?.name,
    player?.current_team_name,
    player?.club?.name,
    player?.club_name
  ];

  for (const candidate of candidates) {
    if (
      typeof candidate === "string" &&
      candidate.trim()
    ) {
      return candidate.trim();
    }
  }

  return "";
}

async function resolvePlayerTeam(
  player: any,
  options: { forceRefresh?: boolean } = {}
) {
  const directId =
    playerTeamId(player);

  if (directId > 0) {
    const directTeam =
      await getTeamById(directId, options);

    if (directTeam?.id) {
      return directTeam;
    }
  }

  const name =
    playerTeamName(player);

  if (name) {
    const teams =
      await findTeam(name);

    const exact =
      teams.find(
        (candidate: any) =>
          String(
            candidate?.name ?? ""
          )
            .trim()
            .toLowerCase() ===
          name.toLowerCase()
      ) ?? teams[0];

    if (exact?.id) {
      return exact;
    }
  }

  return null;
}

function playerIdForFallback(
  player: any
): number {
  return Number(
    player?.id ??
    player?.player_id ??
    0
  );
}

function playerNationalTeamId(
  player: any
): number {
  const candidates = [
    player?.national_team_id,
    player?.nationalTeamId,
    player?.national_team?.id,
    player?.nationalTeam?.id,
    player?.international_team_id,
    player?.internationalTeamId,
    player?.international_team?.id,
    player?.internationalTeam?.id
  ];

  for (const candidate of candidates) {
    const number = Number(candidate);

    if (
      Number.isFinite(number) &&
      number > 0
    ) {
      return number;
    }
  }

  return 0;
}

function playerNationalTeamName(
  player: any
): string {
  const candidates = [
    player?.national_team?.name,
    player?.nationalTeam?.name,
    player?.national_team_name,
    player?.nationalTeamName,
    player?.international_team?.name,
    player?.internationalTeam?.name,
    player?.international_team_name,
    player?.internationalTeamName,
    player?.nationality?.name,
    player?.country?.name,
    player?.nationality,
    player?.country
  ];

  for (const candidate of candidates) {
    if (
      typeof candidate === "string" &&
      candidate.trim()
    ) {
      return candidate.trim();
    }

    if (
      candidate &&
      typeof candidate === "object"
    ) {
      const name =
        candidate?.name ??
        candidate?.country_name ??
        candidate?.country;

      if (
        typeof name === "string" &&
        name.trim()
      ) {
        return name.trim();
      }
    }
  }

  return "";
}

function isNationalTeam(
  team: any
): boolean {
  const flags = [
    team?.is_national_team,
    team?.national_team,
    team?.is_national
  ];

  if (
    flags.some(
      (value: any) =>
        value === true ||
        String(value).toLowerCase() === "true"
    )
  ) {
    return true;
  }

  const types = [
    team?.type,
    team?.team_type,
    team?.category,
    team?.kind
  ]
    .map(
      (value: any) =>
        String(value ?? "").toLowerCase()
    );

  return types.some(
    (value: string) =>
      value.includes("national")
  );
}

async function resolvePlayerNationalTeam(
  player: any,
  options: { forceRefresh?: boolean } = {}
) {
  const directId =
    playerNationalTeamId(player);

  if (directId > 0) {
    const directTeam =
      await getTeamById(directId, options);

    if (directTeam?.id) {
      return directTeam;
    }
  }

  const discoveredName =
    playerNationalTeamName(player);

  /*
   * BSD may expose the national team directly or expose
   * the player's national-team name through the player record.
   * Use the discovered value, with Chile as the BBD-specific
   * fallback when BSD omits the national-team field.
   */
  const names = [
    discoveredName,
    playerIdForFallback(player) === 6230
      ? "Chile"
      : ""
  ].filter(
    (value, index, array) =>
      value &&
      array.indexOf(value) === index
  );

  for (const name of names) {
    const teams =
      await findTeam(name);

    const national =
      teams.find(
        (candidate: any) =>
          isNationalTeam(candidate)
      );

    if (national?.id) {
      return national;
    }

    const exact =
      teams.find(
        (candidate: any) =>
          String(
            candidate?.name ?? ""
          )
            .trim()
            .toLowerCase() ===
          name.toLowerCase()
      );

    if (exact?.id && isNationalTeam(exact)) {
      return exact;
    }
  }

  return null;
}

function fixtureTimestamp(
  fixture: any
): number {
  const candidates = [
    fixture?.date,
    fixture?.time?.kickoff_at,
    fixture?.time?.start_time,
    fixture?.kickoff_at,
    fixture?.kickoff,
    fixture?.event_date,
    fixture?.start_time
  ];

  for (const candidate of candidates) {
    if (!candidate) {
      continue;
    }

    const timestamp =
      new Date(candidate).getTime();

    if (!Number.isNaN(timestamp)) {
      return timestamp;
    }
  }

  return 0;
}

function tagFixture(
  fixture: any,
  trackedTeam: any,
  teamType: "club" | "national"
) {
  if (!fixture) {
    return null;
  }

  const normalised =
    normaliseFixture(
      fixture,
      Number(trackedTeam.id)
    );

  return {
    ...normalised,
    tracked_team_id:
      Number(trackedTeam.id),
    tracked_team_name:
      trackedTeam.name ??
      "Unknown",
    tracked_team_type:
      teamType
  };
}



function mergeUpcomingFixtures(
  clubFixtures: any[],
  nationalFixtures: any[]
): any[] {
  return dedupeFixturesByTeamsAndKickoff([
    ...clubFixtures,
    ...nationalFixtures
  ])
    .filter(
      (fixture) =>
        fixture &&
        fixtureTimestamp(fixture) > Date.now()
    )
    .sort(
      (a, b) =>
        fixtureTimestamp(a) -
        fixtureTimestamp(b)
    )
    .slice(0, 11);
}

function chooseLatestFinishedFixture(
  clubLast: any,
  nationalLast: any
) {
  const candidates =
    [
      {
        fixture: clubLast,
        teamType: "club" as const
      },
      {
        fixture: nationalLast,
        teamType: "national" as const
      }
    ]
      .filter(
        (entry) =>
          entry.fixture &&
          fixtureTimestamp(
            entry.fixture
          ) > 0
      )
      .sort(
        (a, b) =>
          fixtureTimestamp(
            b.fixture
          ) -
          fixtureTimestamp(
            a.fixture
          )
      );

  return candidates[0] ?? null;
}

function chooseLiveFixture(
  clubLive: any,
  nationalLive: any
) {
  const candidates =
    [
      {
        fixture: clubLive,
        teamType: "club" as const
      },
      {
        fixture: nationalLive,
        teamType: "national" as const
      }
    ]
      .filter(
        (entry) =>
          entry.fixture
      )
      .sort(
        (a, b) =>
          fixtureTimestamp(
            a.fixture
          ) -
          fixtureTimestamp(
            b.fixture
          )
      );

  return candidates[0] ?? null;
}

function hasConfirmedFinalResult(fixture: any): boolean {
  return isFinalFixture(fixture);
}
function normaliseFixtureTeamNameForDedupe(value: any): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function upcomingFixtureDeduplicationKey(fixture: any): string {
  const homeName = normaliseFixtureTeamNameForDedupe(
    fixture?.home_team?.name ??
    fixture?.home?.name ??
    fixture?.home_team_name ??
    fixture?.home_name
  );
  const awayName = normaliseFixtureTeamNameForDedupe(
    fixture?.away_team?.name ??
    fixture?.away?.name ??
    fixture?.away_team_name ??
    fixture?.away_name
  );
  const timestamp = fixtureTimestamp(fixture);

  if (homeName && awayName && timestamp > 0) {
    const teams = [homeName, awayName].sort();
    return teams[0] + "|" + teams[1] + "|" + String(Math.round(timestamp / 60000));
  }

  const id = fixture?.id ?? fixture?.event_id ?? fixture?.fixture_id;
  return id !== null && id !== undefined && String(id).trim()
    ? "id:" + String(id)
    : "";
}

function dedupeFixturesByTeamsAndKickoff(fixtures: any[]): any[] {
  const seen = new Set<string>();

  return (Array.isArray(fixtures) ? fixtures : []).filter((fixture) => {
    const key = upcomingFixtureDeduplicationKey(fixture);
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}


function normaliseDiagnosticTeamName(value: any): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ");
}

function diagnosticFixtureTeamName(fixture: any, side: "home" | "away"): string {
  const candidates = [
    fixture?.[side],
    fixture?.[`${side}_team`],
    fixture?.[`${side}Team`],
    fixture?.teams?.[side],
    fixture?.participants?.[side]
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }

    const name =
      candidate?.name ??
      candidate?.team_name ??
      candidate?.full_name ??
      candidate?.short_name;

    if (typeof name === "string" && name.trim()) {
      return name.trim();
    }
  }

  const fallback =
    fixture?.[`${side}_team_name`] ??
    fixture?.[`${side}_name`] ??
    "";

  return typeof fallback === "string" ? fallback.trim() : "";
}

function diagnosticFixtureDate(fixture: any): string | null {
  const value =
    fixture?.time?.kickoff_at ??
    fixture?.time?.start_time ??
    fixture?.kickoff_at ??
    fixture?.kickoff ??
    fixture?.event_date ??
    fixture?.date ??
    fixture?.start_time ??
    null;

  return value === null || value === undefined
    ? null
    : String(value);
}

function diagnosticFixtureSummary(fixture: any) {
  return {
    id: fixture?.id ?? fixture?.event_id ?? null,
    date: diagnosticFixtureDate(fixture),
    status: fixture?.status ?? fixture?.time?.status ?? null,
    home: diagnosticFixtureTeamName(fixture, "home"),
    away: diagnosticFixtureTeamName(fixture, "away"),
    home_id:
      fixture?.home?.id ??
      fixture?.home_team?.id ??
      fixture?.home_team_id ??
      null,
    away_id:
      fixture?.away?.id ??
      fixture?.away_team?.id ??
      fixture?.away_team_id ??
      null
  };
}

async function getNationalTeamEventDiagnostics(
  teamName: string,
  teamId: number
) {
  const checkedAt = new Date().toISOString();
  const now = Date.now();
  const dateFrom = new Date(now).toISOString().slice(0, 10);
  const dateTo = new Date(now + 365 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const queries: Array<{
    key: string;
    params: Record<string, string | number>;
  }> = [
    {
      key: "by_name_upcoming",
      params: {
        team_name: teamName,
        date_from: dateFrom,
        date_to: dateTo,
        status: "upcoming",
        limit: 100
      }
    },
    {
      key: "by_name_all_statuses",
      params: {
        team_name: teamName,
        date_from: dateFrom,
        date_to: dateTo,
        limit: 100
      }
    }
  ];

  if (teamId > 0) {
    queries.unshift({
      key: "by_id_upcoming",
      params: {
        team_id: teamId,
        date_from: dateFrom,
        date_to: dateTo,
        status: "upcoming",
        limit: 100
      }
    });
  }

  const queryResults = await Promise.all(
    queries.map(async ({ key, params }) => {
      try {
        const data = await getBsdEventsForDiagnostics(params);
        const events = responseArray(data);
        const target = normaliseDiagnosticTeamName(teamName);

        const exactMatches = events.filter((fixture) => {
          const home = normaliseDiagnosticTeamName(
            diagnosticFixtureTeamName(fixture, "home")
          );
          const away = normaliseDiagnosticTeamName(
            diagnosticFixtureTeamName(fixture, "away")
          );

          return home === target || away === target;
        });

        const partialMatches = events.filter((fixture) => {
          const home = normaliseDiagnosticTeamName(
            diagnosticFixtureTeamName(fixture, "home")
          );
          const away = normaliseDiagnosticTeamName(
            diagnosticFixtureTeamName(fixture, "away")
          );

          return (
            (home && home.includes(target)) ||
            (away && away.includes(target))
          );
        });

        const futureExactMatches = exactMatches.filter((fixture) => {
          const date = diagnosticFixtureDate(fixture);
          const timestamp = date ? new Date(date).getTime() : NaN;

          return Number.isFinite(timestamp) && timestamp > Date.now();
        });

        return {
          query: key,
          params,
          http_status: 200,
          response_shape: Array.isArray(data) ? "array" : typeof data,
          response_keys:
            data && typeof data === "object" && !Array.isArray(data)
              ? Object.keys(data).slice(0, 20)
              : [],
          response_count: events.length,
          exact_team_match_count: exactMatches.length,
          partial_team_match_count: partialMatches.length,
          future_exact_team_match_count: futureExactMatches.length,
          exact_matches_sample: exactMatches
            .slice(0, 12)
            .map(diagnosticFixtureSummary),
          partial_matches_sample: partialMatches
            .slice(0, 12)
            .map(diagnosticFixtureSummary),
          first_returned_sample: events
            .slice(0, 8)
            .map(diagnosticFixtureSummary)
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const statusMatch = /^BSD API (\d{3}):/.exec(message);

        return {
          query: key,
          params,
          http_status: statusMatch ? Number(statusMatch[1]) : null,
          error: (statusMatch ? message.replace(/^BSD API \d{3}:\s*/, "") : message).slice(0, 500)
        };
      }
    })
  );

  return {
    checked_at: checkedAt,
    date_window: {
      date_from: dateFrom,
      date_to: dateTo
    },
    team: {
      id: teamId || null,
      name: teamName
    },
    queries: queryResults
  };
}



function normaliseFotMobTeamName(value: any): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function getFotMobNationalTeamFixtures(
  teamName: string,
  trackedTeamId: number
): Promise<{ fixtures: any[]; diagnostics: Record<string, any> }> {
  const checkedAt = new Date().toISOString();
  const targetName = normaliseFotMobTeamName(teamName);

  try {
    const searchUrl = new URL("https://www.fotmob.com/api/data/search/suggest");
    searchUrl.searchParams.set("term", teamName);
    const searchResponse = await fetch(searchUrl, {
      headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
      cache: "no-store"
    });

    if (!searchResponse.ok) {
      throw new Error("FotMob team search returned HTTP " + searchResponse.status + ".");
    }

    const searchData: any = await searchResponse.json();
    const suggestions = Array.isArray(searchData)
      ? searchData.flatMap((group: any) => Array.isArray(group?.suggestions) ? group.suggestions : [])
      : [];
    const team = suggestions.find((candidate: any) =>
      candidate?.type === "team" &&
      normaliseFotMobTeamName(candidate?.name) === targetName
    );
    const fotmobTeamId = Number(team?.id);

    if (!Number.isFinite(fotmobTeamId) || fotmobTeamId <= 0) {
      return {
        fixtures: [],
        diagnostics: {
          checked_at: checkedAt,
          provider: "FotMob",
          searched_team: teamName,
          exact_team_found: false,
          fixture_count: 0
        }
      };
    }

    const teamUrl = new URL("https://www.fotmob.com/api/data/teams");
    teamUrl.searchParams.set("id", String(fotmobTeamId));
    const teamResponse = await fetch(teamUrl, {
      headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
      cache: "no-store"
    });

    if (!teamResponse.ok) {
      throw new Error("FotMob team fixtures returned HTTP " + teamResponse.status + ".");
    }

    const teamData: any = await teamResponse.json();
    const allFixtures = teamData?.fixtures?.allFixtures;
    const fixtureList = Array.isArray(allFixtures?.fixtures) ? allFixtures.fixtures : [];
    const nextMatch = allFixtures?.nextMatch ?? null;
    const uniqueFixtures = new Map<string, any>();

    for (const fixture of [...fixtureList, ...(nextMatch ? [nextMatch] : [])]) {
      const key = String(
        fixture?.id ??
        fixture?.pageUrl ??
        (String(fixture?.status?.utcTime ?? "") + "|" +
          String(fixture?.home?.name ?? "") + "|" +
          String(fixture?.away?.name ?? ""))
      );
      if (key) uniqueFixtures.set(key, fixture);
    }

    const now = Date.now();
    const futureFixtures = [...uniqueFixtures.values()]
      .filter((fixture: any) => {
        const homeName = normaliseFotMobTeamName(fixture?.home?.name);
        const awayName = normaliseFotMobTeamName(fixture?.away?.name);
        const date = fixture?.status?.utcTime;
        const timestamp = date ? new Date(date).getTime() : NaN;

        return (
          (homeName === targetName || awayName === targetName) &&
          Number.isFinite(timestamp) &&
          timestamp > now &&
          fixture?.status?.cancelled !== true &&
          fixture?.notStarted !== false
        );
      })
      .sort((a: any, b: any) =>
        new Date(a.status.utcTime).getTime() - new Date(b.status.utcTime).getTime()
      );

    const normalisedFixtures = futureFixtures.map((fixture: any) => {
      const homeName = String(fixture?.home?.name ?? "").trim();
      const awayName = String(fixture?.away?.name ?? "").trim();
      const homeIsTracked = normaliseFotMobTeamName(homeName) === targetName;
      const awayIsTracked = normaliseFotMobTeamName(awayName) === targetName;

      return {
        ...fixture,
        date: fixture.status?.utcTime ?? null,
        home: {
          id: homeIsTracked ? (trackedTeamId || Number(fixture?.home?.id) || 0) : (Number(fixture?.home?.id) || 0),
          name: homeName
        },
        away: {
          id: awayIsTracked ? (trackedTeamId || Number(fixture?.away?.id) || 0) : (Number(fixture?.away?.id) || 0),
          name: awayName
        },
        home_score: fixture?.home?.score ?? null,
        away_score: fixture?.away?.score ?? null,
        status: fixture?.status?.finished === true ? "finished" : "upcoming",
        fixture_source: "fotmob"
      };
    });

    return {
      fixtures: normalisedFixtures,
      diagnostics: {
        checked_at: checkedAt,
        provider: "FotMob",
        searched_team: teamName,
        resolved_team: team?.name ?? null,
        resolved_team_id: fotmobTeamId,
        team_details_id: teamData?.details?.id ?? null,
        fixture_list_count: fixtureList.length,
        next_match_present: Boolean(nextMatch),
        future_exact_team_fixture_count: normalisedFixtures.length,
        future_fixture_sample: normalisedFixtures.slice(0, 6).map((fixture: any) => ({
          id: fixture.id ?? null,
          date: fixture.date,
          home: fixture.home?.name,
          away: fixture.away?.name
        }))
      }
    };
  } catch (error) {
    return {
      fixtures: [],
      diagnostics: {
        checked_at: checkedAt,
        provider: "FotMob",
        searched_team: teamName,
        error: error instanceof Error ? error.message : String(error)
      }
    };
  }
}

export async function refreshPlayerPage(
  options: { forceReferenceRefresh?: boolean } = {}
) {
  const forceReferenceRefresh = options.forceReferenceRefresh === true;
  await assertBsdApiCircuitClosed();
  const supabase = getSupabaseAdmin();
  const { data: existingPageState, error: existingPageStateError } = await supabase.from("player_page").select("player_status, live_fixture, last_fixture, next_fixtures, updated_at").eq("id", 1).maybeSingle();
  if (existingPageStateError) throw new Error(`Could not read existing page state: ${existingPageStateError.message}`);
  const existingPlayerStatus = existingPageState?.player_status && typeof existingPageState.player_status === "object" ? existingPageState.player_status : {};
  const existingPostMatchRefresh = existingPlayerStatus.post_match_refresh ?? null;
  const existingLiveFixture = existingPageState?.live_fixture && typeof existingPageState.live_fixture === "object" ? existingPageState.live_fixture : null;
  const cachedNationalTeamReference = existingPlayerStatus.national_team_reference &&
    typeof existingPlayerStatus.national_team_reference === "object" &&
    Number(existingPlayerStatus.national_team_reference.id) > 0 &&
    typeof existingPlayerStatus.national_team_reference.name === "string" &&
    existingPlayerStatus.national_team_reference.name.trim()
      ? existingPlayerStatus.national_team_reference
      : null;
  // This refresh file belongs exclusively to the Ben Brereton Díaz site.
  // Keep the player identity fixed here so the BBD Supabase row can never
  // accidentally be populated with another player.
  const playerName =
    "Ben Brereton Díaz";

  const playerId =
    6230;

  const player =
    await getPlayer(
      playerId,
      { forceRefresh: forceReferenceRefresh }
    );

  if (!player) {
    throw new Error(
      `Could not find player ID ${playerId}.`
    );
  }

  /*
   * Resolve Ben's current operational club from the BSD player record.
   * This mirrors the Hamza refresh architecture: the player ID is the
   * source of truth, rather than a permanently hardcoded club name.
   * After a transfer, a refresh will therefore follow the new club once
   * BSD updates the player record.
   */
  const team =
    await resolvePlayerTeam(
      player,
      { forceRefresh: forceReferenceRefresh }
    );

  if (!team?.id) {
    throw new Error(
      `Could not determine the current club for player ID ${playerId}.`
    );
  }

  /*
   * Resolve the player's national team
   * from the player record where possible.
   * If BSD only exposes nationality on the
   * player record, use that as a discovery
   * key and prefer a team marked as national.
   */
  const nationalTeam =
    !forceReferenceRefresh && cachedNationalTeamReference
      ? cachedNationalTeamReference
      : (await resolvePlayerNationalTeam(
          player,
          { forceRefresh: forceReferenceRefresh }
        )) ?? cachedNationalTeamReference;

  const nationalTeamId = Number(nationalTeam?.id) || 0;

  const emptyFixtures = { live: null, last: null, next: [] };
  const [
    squad,
    clubFixtures,
    nationalSquad,
    nationalFixturesById
  ] = await Promise.all([
    getTeamSquad(team.id),
    getTeamFixtures(team.id),
    nationalTeamId > 0 ? getTeamSquad(nationalTeamId) : Promise.resolve([]),
    nationalTeamId > 0 ? getTeamFixtures(nationalTeamId) : Promise.resolve(emptyFixtures)
  ]);

  /*
   * Prefer the existing team-ID lookup. If it has no future fixtures,
   * retry by the national team's name. This avoids relying on the provider
   * returning a usable national-team ID for every player.
   */
  const nationalFixturesByName =
    nationalTeam?.name && (nationalTeamId <= 0 || nationalFixturesById.next.length === 0)
      ? await getTeamFixturesByName(nationalTeam.name)
      : emptyFixtures;

  const nationalBsdLast =
    nationalFixturesById.last ?? nationalFixturesByName.last;
  const nationalBsdUpcoming =
    nationalFixturesById.next.length > 0
      ? nationalFixturesById.next
      : nationalFixturesByName.next;

  const useFotMobEmergencyFallback = nationalBsdUpcoming.length === 0;
  const nationalTeamFotMobResult =
    useFotMobEmergencyFallback && nationalTeam?.name
      ? await getFotMobNationalTeamFixtures(nationalTeam.name, nationalTeamId)
      : {
          fixtures: [],
          diagnostics: {
            skipped: !nationalTeam?.name
              ? "No national team was resolved."
              : "BSD supplied eligible upcoming fixtures; FotMob fallback not needed."
          }
        };

  const nationalUpcomingFromBsd = nationalBsdUpcoming;
  const nationalUpcomingFromProviders = dedupeFixturesByTeamsAndKickoff(
    nationalBsdUpcoming.length > 0
      ? nationalBsdUpcoming
      : nationalTeamFotMobResult.fixtures
  );
  const nationalFotMobAddedCount =
    nationalBsdUpcoming.length === 0 ? nationalUpcomingFromProviders.length : 0;

  const nationalFixtures = {
    live: nationalFixturesById.live ?? nationalFixturesByName.live,
    last: nationalBsdLast,
    next: nationalUpcomingFromProviders
  };

  const cachedNationalDiagnostics = existingPlayerStatus.national_team_lookup;
  const cachedNationalDiagnosticsAt = Date.parse(String(cachedNationalDiagnostics?.checked_at ?? ""));
  const cachedNationalQueriesSucceeded =
    Array.isArray(cachedNationalDiagnostics?.queries) &&
    cachedNationalDiagnostics.queries.length > 0 &&
    cachedNationalDiagnostics.queries.every((query: any) =>
      Number(query?.http_status) >= 200 &&
      Number(query?.http_status) < 300 &&
      !query?.error &&
      !query?.parse_error
    );
  const cachedNationalDiagnosticsFresh =
    Number.isFinite(cachedNationalDiagnosticsAt) &&
    cachedNationalDiagnosticsAt <= Date.now() &&
    Date.now() - cachedNationalDiagnosticsAt < 6 * 60 * 60 * 1000 &&
    Number(cachedNationalDiagnostics?.team?.id ?? 0) === nationalTeamId &&
    String(cachedNationalDiagnostics?.team?.name ?? "").trim().toLowerCase() ===
      String(nationalTeam?.name ?? "").trim().toLowerCase();

  const nationalTeamEventDiagnostics = nationalTeam?.name
    ? !forceReferenceRefresh && cachedNationalQueriesSucceeded && cachedNationalDiagnosticsFresh
      ? { ...cachedNationalDiagnostics, reused_from_cache: true }
      : await getNationalTeamEventDiagnostics(nationalTeam.name, nationalTeamId)
    : {
        checked_at: new Date().toISOString(),
        team: null,
        skipped: "No national team was resolved."
      };

  Object.assign(nationalTeamEventDiagnostics, {
    fotmob_emergency_fallback: nationalTeamFotMobResult.diagnostics,
    application_lookup: {
      team_id_lookup_attempted: nationalTeamId > 0,
      team_id_upcoming_count: nationalFixturesById.next.length,
      team_name_lookup_attempted: Boolean(
        nationalTeam?.name &&
        (nationalTeamId <= 0 || nationalFixturesById.next.length === 0)
      ),
      team_name_upcoming_count: nationalFixturesByName.next.length,
      fotmob_fallback_attempted: Boolean(nationalTeam?.name),
      fotmob_upcoming_count: nationalTeamFotMobResult.fixtures.length,
      fotmob_fallback_used_count: nationalFotMobAddedCount,
      selected_upcoming_source:
        nationalBsdUpcoming.length > 0
          ? (nationalFixturesById.next.length > 0 ? "team_id" : "team_name")
          : nationalTeamFotMobResult.fixtures.length > 0
            ? "fotmob"
            : "none"
    }
  });

  const nationalTeamLookup = nationalTeamEventDiagnostics;

  const squadPlayer =
    squad.find(
      (p: any) =>
        Number(
          p.id ??
          p.player?.id
        ) ===
        playerId
    ) ?? null;

  const nationalSquadPlayer =
    nationalSquad.find(
      (p: any) =>
        Number(
          p.id ??
          p.player?.id
        ) ===
        playerId
    ) ?? null;

  const latestFinished =
    chooseLatestFinishedFixture(
      clubFixtures.last,
      nationalFixtures.last
    );

  if (!latestFinished?.fixture) {
    throw new Error(
      "Could not find a latest completed club or national-team match."
    );
  }

  const latestLast =
    latestFinished.fixture;

  const lastTeam =
    latestFinished.teamType ===
    "national"
      ? nationalTeam
      : team;

  if (!lastTeam?.id) {
    throw new Error(
      "Could not determine the team associated with the latest match."
    );
  }

  const lastSquadPlayer =
    latestFinished.teamType ===
    "national"
      ? nationalSquadPlayer
      : squadPlayer;

  const existingLastFixture =
    existingPageState?.last_fixture && typeof existingPageState.last_fixture === "object"
      ? existingPageState.last_fixture
      : null;
  const sameExistingLastFixture =
    Number(existingLastFixture?.id ?? existingLastFixture?.event_id) === Number(latestLast.id);
  const previousLastStatus =
    sameExistingLastFixture && existingLastFixture?.player_status && typeof existingLastFixture.player_status === "object"
      ? existingLastFixture.player_status
      : null;
  const storedLastFixtureLineupData =
    sameExistingLastFixture &&
    existingLastFixture?.lineup_data &&
    typeof existingLastFixture.lineup_data === "object" &&
    Array.isArray(existingLastFixture.lineup_data.lineups) &&
    existingLastFixture.lineup_data.lineups.length > 0 &&
    isConfirmedLineupData(existingLastFixture.lineup_data)
      ? existingLastFixture.lineup_data
      : null;

  const storedLastSelection =
    existingPlayerStatus.next_match && typeof existingPlayerStatus.next_match === "object" &&
    Number(existingPlayerStatus.next_match.lineup_fixture_id) === Number(latestLast.id)
      ? existingPlayerStatus.next_match
      : null;
  const storedLastSelectionStatus = String(storedLastSelection?.status ?? storedLastSelection?.type ?? "");
  const latestSelectionIsConfirmed = [
    "confirmed_start",
    "confirmed_bench",
    "confirmed_not_in_squad"
  ].includes(storedLastSelectionStatus);
  const storedSelectionLineupData =
    storedLastSelection?.lineup_data && typeof storedLastSelection.lineup_data === "object" &&
    Array.isArray(storedLastSelection.lineup_data.lineups) &&
    storedLastSelection.lineup_data.lineups.length > 0 &&
    isConfirmedLineupData(storedLastSelection.lineup_data)
      ? storedLastSelection.lineup_data
      : null;
  const syntheticLatestLineup = {
    status: latestSelectionIsConfirmed || latestLast.is_fallback_fixture ? "confirmed" : "unavailable",
    lineups: [{
      starting_xi: storedLastSelectionStatus === "confirmed_start" || latestLast.is_fallback_fixture
        ? [{ id: playerId, player: { id: playerId }, is_starter: true }]
        : [],
      substitutes: storedLastSelectionStatus === "confirmed_bench"
        ? [{ id: playerId, player: { id: playerId }, is_substitute: true }]
        : []
    }]
  };

  const [fetchedLineupData, playerStats, rawIncidents] = await Promise.all([
    latestLast.is_fallback_fixture
      ? Promise.resolve(null)
      : storedLastFixtureLineupData || storedSelectionLineupData
        ? Promise.resolve(null)
        : getLineups(latestLast.id).catch(() => null),
    latestLast.is_fallback_fixture
      ? Promise.resolve([{ id: playerId, minutes: 90 }])
      : getFixturePlayerStats(latestLast.id),
    latestLast.is_fallback_fixture
      ? Promise.resolve(latestLast.incidents ?? [])
      : getFixtureIncidents(latestLast.id)
  ]);

  const fetchedConfirmedLineupData =
    fetchedLineupData &&
    typeof fetchedLineupData === "object" &&
    isConfirmedLineupData(fetchedLineupData) &&
    Array.isArray(fetchedLineupData.lineups) &&
    fetchedLineupData.lineups.length > 0
      ? fetchedLineupData
      : null;
  const lineupData =
    storedLastFixtureLineupData ??
    storedSelectionLineupData ??
    fetchedConfirmedLineupData ??
    syntheticLatestLineup;

  const incidents =
    await normaliseIncidents(
      responseArray(
        rawIncidents
      )
    );

  const actualPlayerName =
    player?.name ??
    squadPlayer?.name ??
    nationalSquadPlayer?.name ??
    playerName;

  const completedLineupFixture = tagFixture(latestLast, lastTeam, latestFinished.teamType);
  const confirmedHistoricalXI = extractConfirmedStartingXI(
    lineupData,
    completedLineupFixture,
    playerId,
    actualPlayerName
  );
  const appearanceLineups =
    confirmedHistoricalXI?.playerRole === "starting"
      ? [{ starting_xi: [{ id: playerId, player: { id: playerId }, is_starter: true }] }]
      : confirmedHistoricalXI?.playerRole === "substitute"
        ? [{ substitutes: [{ id: playerId, player: { id: playerId }, is_substitute: true }] }]
        : lineupData.lineups;

  let lastStatus =
    playerPlayed(
      playerId,
      actualPlayerName,
      appearanceLineups,
      playerStats,
      incidents
    );

  const preservePreviouslyConfirmedAppearance = shouldPreservePriorCompletedAppearance(
    previousLastStatus,
    {
      lineupConfirmed: Boolean(confirmedHistoricalXI) || latestSelectionIsConfirmed || latestLast.is_fallback_fixture === true,
      hasAppearanceEvidence: lastStatus.played === true
    }
  );
  if (preservePreviouslyConfirmedAppearance && previousLastStatus) {
    lastStatus = previousLastStatus;
  }

  const lineupRole =
    lineupRoleFromValue(
      appearanceLineups,
      playerId
    );

  const bench =
    lineupRole ===
      "substitute" ||
    lastStatus?.type ===
      "unused_substitute" ||
    incidents.some(
      (incident: any) =>
        incident.type ===
          "substitution" &&
        incident.player_in_id ===
          playerId
    );

  const appearanceDetails =
    preservePreviouslyConfirmedAppearance && previousLastStatus?.appearance
      ? previousLastStatus.appearance
      : buildAppearanceDetails(
          playerId,
          actualPlayerName,
          playerStats,
          incidents,
          lastStatus,
          Boolean(lastSquadPlayer),
          bench
        );

  const clubUpcoming =
    [
      ...(
        Array.isArray(
          clubFixtures.next
        )
          ? clubFixtures.next
          : []
      ).map(
        (fixture: any) =>
          tagFixture(
            fixture,
            team,
            "club"
          )
      )
    ];

  const nationalUpcomingTagged =
    nationalUpcomingFromProviders.map(
      (fixture: any) =>
        tagFixture(
          fixture,
          nationalTeam,
          "national"
        )
    );

  const nationalUpcoming =
    dedupeFixturesByTeamsAndKickoff(nationalUpcomingTagged);

  const mergedUpcoming =
    mergeUpcomingFixtures(
      clubUpcoming,
      nationalUpcoming
    );
  const playerOddsResult = await resolvePlayerOddsForRefresh(existingPlayerStatus.player_odds, {
    existingRefresh: existingPlayerStatus.player_odds_refresh,
    clubFixtures: clubUpcoming,
    storedFixtures: existingPageState?.next_fixtures,
    fixtureListLoaded: Array.isArray(clubFixtures.next),
    fullRefresh: true
  });

  const nextFixture =
    mergedUpcoming[0] ??
    null;

  const nextSquadPlayer =
    nextFixture?.tracked_team_type ===
      "national"
      ? nationalSquadPlayer
      : squadPlayer;

  const availabilityStatus =
    getAvailabilityStatus(
      nextSquadPlayer
    );

  const existingNextStatus = existingPlayerStatus.next_match && typeof existingPlayerStatus.next_match === "object" ? existingPlayerStatus.next_match : null;
  const nextFixtureId = Number(nextFixture?.id ?? nextFixture?.event_id);
  const nextFixtureKickoff =
    nextFixture?.time?.kickoff_at ?? nextFixture?.time?.start_time ??
    nextFixture?.kickoff_at ?? nextFixture?.kickoff ?? nextFixture?.event_date ??
    nextFixture?.date ?? nextFixture?.start_time ?? null;
  const previousFixtureKickoff = existingNextStatus?.fixture_kickoff ?? null;
  const nextFixtureKickoffMs = typeof nextFixtureKickoff === "string" ? Date.parse(nextFixtureKickoff) : NaN;
  const previousFixtureKickoffMs = typeof previousFixtureKickoff === "string" ? Date.parse(previousFixtureKickoff) : NaN;
  const sameFixtureInstance =
    Number(existingNextStatus?.lineup_fixture_id) === nextFixtureId &&
    Number.isFinite(nextFixtureKickoffMs) &&
    Number.isFinite(previousFixtureKickoffMs) &&
    Math.abs(nextFixtureKickoffMs - previousFixtureKickoffMs) < 60_000;
  const isTerminalSelection = ["fixture_cancelled", "fixture_postponed"].includes(
    String(existingNextStatus?.status ?? existingNextStatus?.type ?? "")
  );
  const previousCheck = typeof existingNextStatus?.lineup_checked_at === "string" ? Date.parse(existingNextStatus.lineup_checked_at) : NaN;
  const reuseStoredStatus = sameFixtureInstance && !isTerminalSelection &&
    Number.isFinite(previousCheck) && Date.now() - previousCheck < 6 * 60 * 60 * 1000;
  const nextStatus = reuseStoredStatus ? existingNextStatus : await getUpcomingSelectionStatus(nextFixture, playerId, availabilityStatus);

  const liveChoice =
    chooseLiveFixture(
      clubFixtures.live,
      nationalFixtures.live
    );

  const normalisedLiveBase =
    liveChoice?.fixture
      ? tagFixture(
          liveChoice.fixture,
          liveChoice.teamType ===
            "national"
            ? nationalTeam
            : team,
          liveChoice.teamType
        )
      : null;

  const liveSelectionId = Number(normalisedLiveBase?.id ?? normalisedLiveBase?.event_id);
  const liveSelectionKickoff = getFixtureKickoff(normalisedLiveBase);
  const savedLiveSelections = [
    existingPlayerStatus.live_match,
    existingPlayerStatus.next_match
  ].filter((selection: any) => selection && typeof selection === "object");
  const matchingLiveSelections = savedLiveSelections.filter((selection: any) =>
    isSelectionForFixtureInstance(selection, liveSelectionId, liveSelectionKickoff)
  );
  const liveSelectionStatus = matchingLiveSelections.find((selection: any) =>
    ["confirmed_start", "confirmed_bench", "confirmed_not_in_squad"].includes(
      String(selection?.status ?? selection?.type ?? "")
    )
  ) ?? matchingLiveSelections[0] ?? null;

  const livePlayerStatus =
    liveChoice?.fixture
      ? await buildLivePlayerStatus(
          playerId,
          actualPlayerName,
          liveChoice.fixture,
          { selectionStatus: liveSelectionStatus }
        )
      : null;

  const normalisedLive =
    normalisedLiveBase
      ? {
          ...applyCanonicalLiveStatus(normalisedLiveBase),
          player_status:
            livePlayerStatus
        }
      : null;

  const normalisedLast =
    tagFixture(
      latestLast,
      lastTeam,
      latestFinished.teamType
    );

  const liveFixtureId = Number(normalisedLiveBase?.id ?? normalisedLiveBase?.event_id);
  const liveFixtureKickoff = getFixtureKickoff(normalisedLiveBase);
  const sameTrackedFixture = isSameFixtureInstance(existingPostMatchRefresh, liveFixtureId, liveFixtureKickoff);
  const monitorNow = new Date().toISOString();
  let postMatchRefresh: any = existingPostMatchRefresh;
  let awaitingFinal = false;
  let publishedLive = normalisedLive;
  if (normalisedLiveBase && Number.isSafeInteger(liveFixtureId) && liveFixtureId > 0 && liveFixtureKickoff) {
    const progressBaseline = sameTrackedFixture ? existingPostMatchRefresh?.fixture ?? existingLiveFixture : existingLiveFixture;
    awaitingFinal = existingPostMatchRefresh?.completed !== true && existingPostMatchRefresh?.cancelled !== true &&
      isAwaitingFinalStatus(normalisedLiveBase, liveFixtureKickoff, Date.parse(monitorNow), progressBaseline);
    postMatchRefresh = createPostMatchRefreshMonitor(existingPostMatchRefresh, normalisedLiveBase, monitorNow);
    if (postMatchRefresh?.active === true) {
      postMatchRefresh = { ...postMatchRefresh, fixture: normalisedLiveBase,
        awaiting_final_attempts: awaitingFinal ? Number(postMatchRefresh.awaiting_final_attempts ?? 0) : 0,
        lifecycle_state: awaitingFinal ? "awaiting_final" : "live" };
    }
    if (awaitingFinal && existingLiveFixture && isSameFixtureInstance(existingLiveFixture, liveFixtureId, liveFixtureKickoff)) {
      publishedLive = { ...normalisedLiveBase,
        player_status: existingLiveFixture.player_status ?? existingPostMatchRefresh?.fixture?.player_status ?? livePlayerStatus };
    }
  } else if (existingPostMatchRefresh?.active === true) {
    const finishedTrackedFixture = isSameFixtureInstance(existingPostMatchRefresh,
      Number(normalisedLast?.id ?? normalisedLast?.event_id), getFixtureKickoff(normalisedLast)) && hasConfirmedFinalResult(normalisedLast);
    postMatchRefresh = finishedTrackedFixture
      ? { ...existingPostMatchRefresh, active: false, completed: true, completed_at: monitorNow, fixture: null, last_error: null }
      : existingPostMatchRefresh;
  }
  const lifecycleFixture = normalisedLiveBase ?? normalisedLast;
  const lifecycleFixtureId = Number(lifecycleFixture?.id ?? lifecycleFixture?.event_id);
  const lifecycleFixtureKickoff = getFixtureKickoff(lifecycleFixture);
  const lifecycleSelection = isSelectionForFixtureInstance(nextStatus, lifecycleFixtureId, lifecycleFixtureKickoff) ? nextStatus : null;
  const previousLifecycle = existingPlayerStatus.fixture_lifecycle ?? null;
  const lifecycleState = awaitingFinal ? "awaiting_final" : getFixtureLifecycleState(lifecycleFixture, lifecycleSelection);
  const fixtureLifecycle = lifecycleFixture && lifecycleFixtureId > 0
    ? { fixture_id: lifecycleFixtureId, kickoff_at: lifecycleFixtureKickoff, state: lifecycleState,
        provider_status: normaliseFixtureStatus(lifecycleFixture), updated_at: monitorNow }
    : previousLifecycle;
  const fullRefreshAt = new Date().toISOString();
  const payload = {
    last_full_refresh_at: fullRefreshAt,
    last_fixture_discovery_at: fullRefreshAt,
    id:
      1,

    player_id:
      playerId,

    player_name:
      actualPlayerName,

    team_id:
      team.id,

    team_name:
      team.name,

    team_logo:
      team.logo ??
      null,

    player_photo:
      player?.photo ??
      squadPlayer?.photo ??
      nationalSquadPlayer?.photo ??
      null,

    live_fixture:
      publishedLive,

    last_fixture: {
      ...normalisedLast,

      lineup_data: lineupData,

      incidents,

      player_status: {
        ...lastStatus,

        appearance:
          appearanceDetails
      }
    },

    next_fixtures:
      mergedUpcoming,

    player_status: {
      latest_match: {
        ...lastStatus,

        appearance:
          appearanceDetails
      },

      next_match:
        nextStatus,

      live_match:
        liveSelectionStatus ?? existingPlayerStatus.live_match ?? null,

      post_match_refresh:
        postMatchRefresh,

      fixture_lifecycle:
        fixtureLifecycle,

      cancelled_fixtures:
        Array.isArray(existingPlayerStatus.cancelled_fixtures) ? existingPlayerStatus.cancelled_fixtures : [],

      excluded_friendly_matches:
        Array.isArray(existingPlayerStatus.excluded_friendly_matches) ? existingPlayerStatus.excluded_friendly_matches : [],

      national_team_reference:
        nationalTeam?.id
          ? {
              id: Number(nationalTeam.id),
              name: String(nationalTeam.name ?? "").trim(),
              logo: nationalTeam.logo ?? null
            }
          : cachedNationalTeamReference,
      national_team_lookup:
        nationalTeamLookup,

      player_odds:
        playerOddsResult.odds,

      player_odds_refresh:
        playerOddsResult.refresh,

      completed_matches:
        await buildCompletedMatchArchive({
          existing: existingPlayerStatus.completed_matches,
          lastFixture: {
            ...normalisedLast,
            lineup_data: lineupData,
            incidents,
            player_status: {
              ...lastStatus,
              appearance: appearanceDetails
            }
          },
          latestStatus: {
            ...lastStatus,
            appearance: appearanceDetails
          },
          playerId,
          clubTeamId: Number(team?.id) || 0,
          clubTeamName: String(team?.name ?? ""),
          nationalTeamId: Number(nationalTeam?.id) || 0,
          nationalTeamName: String(nationalTeam?.name ?? ""),
          batchSize: 3
        })
    },

    updated_at:
      new Date().toISOString()
  };

  let saved = false;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: latest, error: latestError } = await supabase
      .from("player_page")
      .select("player_status, live_fixture, last_fixture, next_fixtures, updated_at")
      .eq("id", 1)
      .maybeSingle();
    if (latestError) throw new Error(`Could not re-read page state: ${latestError.message}`);
    const mergedPayload = mergeRefreshWrite(payload, latest, existingPageState);
    let update = supabase.from("player_page").update(mergedPayload).eq("id", 1);
    if (latest?.updated_at) update = update.eq("updated_at", latest.updated_at);
    const { data: savedRow, error } = await update.select("id").maybeSingle();
    if (error) {
      throw new Error(`Supabase error: ${error.message}`);
    }
    if (savedRow) {
      saved = true;
      payload.updated_at = mergedPayload.updated_at;
      payload.player_status = mergedPayload.player_status;
      payload.live_fixture = mergedPayload.live_fixture;
      payload.last_fixture = mergedPayload.last_fixture;
      payload.next_fixtures = mergedPayload.next_fixtures;
      break;
    }
  }
  if (!saved) {
    throw new Error("Refresh write conflicted with a concurrent player_page update.");
  }


  // Match Hamza's Facebook lifecycle: publish only when a previously stored
  // latest result is replaced by a different, confirmed final fixture. The
  // same fixture is revisited only to retry a failed attempt after its token
  // has changed; published and ambiguous attempts are not reposted.
  const previousLastFixture = existingPageState?.last_fixture ?? null;
  const isNewFacebookFixture = isNewConfirmedFixture(previousLastFixture, payload.last_fixture);
  const previousFacebookFixtureId = Number(previousLastFixture?.id ?? previousLastFixture?.event_id);
  const currentFacebookFixtureId = Number(payload.last_fixture?.id ?? payload.last_fixture?.event_id);
  const previousFacebookKickoff = getFixtureKickoff(previousLastFixture);
  const currentFacebookKickoff = getFixtureKickoff(payload.last_fixture);
  const isSameFacebookFixtureInstance =
    previousFacebookFixtureId > 0 &&
    previousFacebookFixtureId === currentFacebookFixtureId &&
    Boolean(previousFacebookKickoff && currentFacebookKickoff) &&
    Math.abs(Date.parse(String(previousFacebookKickoff)) - Date.parse(String(currentFacebookKickoff))) < 60_000;

  if (isNewFacebookFixture || isSameFacebookFixtureInstance) {
    try {
      const facebookResult = await publishBenFacebookMatchResult(
        payload.last_fixture,
        actualPlayerName,
        { retryFailedOnly: !isNewFacebookFixture }
      );
      if (facebookResult.status !== "published" && facebookResult.status !== "already_claimed" &&
          facebookResult.status !== "disabled") {
        console.error("BEN_FACEBOOK_AUTO_POST_NOT_PUBLISHED", {
          fixture_id: payload.last_fixture?.id ?? payload.last_fixture?.event_id ?? null,
          status: facebookResult.status
        });
      }
    } catch (facebookError) {
      // A Facebook outage must not turn a successful football-data refresh
      // into a failed Ben page update.
      console.error("BEN_FACEBOOK_AUTO_POST_UNHANDLED", facebookError instanceof Error ? facebookError.message : "Unknown Facebook publishing error.");
    }
  }

  return {
    ok: true,

    player:
      actualPlayerName,

    team:
      team.name,

    national_team:
      nationalTeam?.name ??
      null,

    national_fixture_source:
      nationalUpcomingFromBsd.length > 0 && nationalFotMobAddedCount > 0
        ? "bsd"
        : nationalUpcomingFromBsd.length > 0
          ? "bsd"
          : nationalTeamFotMobResult.fixtures.length > 0
            ? "fotmob"
            : "none",

    latest_match_type:
      latestFinished.teamType,

    upcoming_match_count:
      mergedUpcoming.length,

    updated_at:
      payload.updated_at,

    incident_count:
      incidents.length,

    incident_types:
      Array.from(
        new Set(
          incidents.map(
            (
              incident
            ) =>
              incident.type
          )
        )
      ),

    appearance_minutes:
      appearanceDetails.minutes,

    appearance_summary:
      appearanceDetails.summary,

    sent_off_minute:
      appearanceDetails.sent_off_minute ?? null
  };
}
