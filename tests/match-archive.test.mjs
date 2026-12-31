import test from "node:test";
import assert from "node:assert/strict";
import { classifyAppearance, deriveMinutes, previousClubCandidates, pruneSeasonArchive, recordNeedsAppearanceRewrite } from "../lib/match-archive-logic.ts";
import { buildMatchSummary } from "../lib/match-record.ts";

function named(id, name) {
  return { player: { id, name } };
}

function completeSheet(starters, substitutes, extra = {}) {
  return {
    team: { id: 20, name: "Sheffield United" },
    players: starters,
    substitutes,
    ...extra
  };
}

const xi = Array.from({ length: 11 }, (_, index) => named(index + 1, `Starter ${index + 1}`));

test("classifies unused substitutes, missing players and injuries from lineup data", () => {
  const unused = classifyAppearance({
    lineups: [{
      starting_xi: [{ player: { id: 1 } }],
      substitutes: [{ player: { id: 6230 } }]
    }]
  }, [], [], 6230);
  assert.equal(unused.type, "unused_substitute");
  assert.equal(unused.played, false);

  const missing = classifyAppearance({
    lineups: [{
      starting_xi: [{ player: { id: 1 } }],
      substitutes: [{ player: { id: 2 } }],
      missing_players: [{ player: { id: 6230 }, reason: "Injured" }]
    }]
  }, [], [], 6230);
  assert.equal(missing.type, "injured");

  const absent = classifyAppearance({
    lineups: [completeSheet(xi, [named(30, "Bench Player")])]
  }, [], [], 6230, { trackedTeamName: "Sheffield United", trackedTeamId: 20 });
  assert.equal(absent.type, "not_selected");
});

test("does not guess not in the squad when lineup data is missing", () => {
  const unknown = classifyAppearance(null, [], [], 6230);
  assert.equal(unknown.type, "unknown");
  assert.equal(unknown.played, false);
  assert.equal(unknown.minutes, null);
});

test("reads BSD nested home and away team sheets", () => {
  const appearance = classifyAppearance({
    status: "confirmed",
    lineups: [{
      lineup_status: "confirmed",
      lineups: {
        home: completeSheet(
          [...xi.slice(0, 10), named(6230, "Ben Brereton Díaz")],
          [named(40, "Bench Player")]
        ),
        away: completeSheet(
          Array.from({ length: 11 }, (_, index) => named(100 + index, `Away ${index + 1}`)),
          [named(140, "Away Bench")]
        )
      }
    }]
  }, [], [], 6230, { trackedTeamName: "Sheffield United", trackedTeamId: 20 });
  assert.equal(appearance.type, "started");
  assert.equal(appearance.played, true);
  assert.equal(appearance.minutes, 90);
});

test("treats a goal as proof that the player appeared and derives minutes from substitutions", () => {
  const appearance = classifyAppearance(null, [], [
    { type: "goal", player_id: 6230, minute: 22 },
    { type: "substitution", player_out_id: 6230, player_in_id: 99, minute: 72 }
  ], 6230);
  assert.equal(appearance.played, true);
  assert.equal(appearance.started, true);
  assert.equal(appearance.minutes, 72);
});

test("derives substitute minutes from the entry minute", () => {
  assert.equal(deriveMinutes({
    started: false,
    subOnAt: 72,
    subOffAt: null,
    sentOffAt: null,
    statsMinutes: null,
    played: true
  }), 18);
  assert.equal(deriveMinutes({
    started: true,
    subOnAt: null,
    subOffAt: null,
    sentOffAt: 80,
    statsMinutes: null,
    played: true
  }), 80);
});

test("rewrites archived records that still use the old appearance version", () => {
  assert.equal(recordNeedsAppearanceRewrite({
    id: 1,
    played: false,
    goals: 1,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    minutes: 0,
    statusType: "not_selected"
  }), true);
  assert.equal(recordNeedsAppearanceRewrite({
    id: 214198,
    played: true,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    minutes: 88,
    statusType: "started",
    appearanceVersion: 2
  }), true);
});

test("reads a parent club from the player profile and ignores the current club", () => {
  const clubs = previousClubCandidates({
    parent_team: { id: 10, name: "Southampton" },
    team: { id: 20, name: "Sheffield United" }
  }, 20);
  assert.deepEqual(clubs, [{ teamId: 10, teamName: "Southampton", teamType: "previous_club" }]);
});

test("drops current-club matches from before the player joined and previous-club matches after the move", () => {
  const sources = [
    { teamId: 20, teamName: "Sheffield United", teamType: "club" },
    { teamId: 10, teamName: "Southampton", teamType: "previous_club" }
  ];
  const records = [
    { id: 1, trackedTeam: "Southampton", kickoff: "2026-08-16T12:00:00Z", played: true, started: false, statusType: "substitute" },
    { id: 2, trackedTeam: "Sheffield United", kickoff: "2026-08-15T12:00:00Z", played: false, started: null, statusType: "not_selected" },
    { id: 3, trackedTeam: "Sheffield United", kickoff: "2026-08-29T12:00:00Z", played: true, started: true, statusType: "started" },
    { id: 4, trackedTeam: "Southampton", kickoff: "2026-09-01T12:00:00Z", played: false, started: null, statusType: "not_selected" }
  ];
  const pruned = pruneSeasonArchive(records, sources).map((record) => record.id);
  assert.deepEqual(pruned, [1, 3]);
});

test("describes unused substitutes and injuries truthfully", () => {
  assert.match(buildMatchSummary({
    played: false,
    started: false,
    statusType: "unused_substitute",
    appearanceSummary: "Unused substitute",
    home: "Sheffield United",
    away: "Fleetwood Town",
    homeScore: 0,
    awayScore: 1,
    minutes: 0,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0
  }, "Ben Brereton Díaz", "en"), /Unused substitute/);
});
