import test from "node:test";
import assert from "node:assert/strict";
import { classifyAppearance, previousClubCandidates, pruneSeasonArchive } from "../lib/match-archive-logic.ts";
import { buildMatchSummary } from "../lib/match-record.ts";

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
    lineups: [{
      starting_xi: [{ player: { id: 1 } }],
      substitutes: [{ player: { id: 2 } }]
    }]
  }, [], [], 6230);
  assert.equal(absent.type, "not_selected");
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
    appearanceSummary: "Didn't start. Didn't come on.",
    home: "Sheffield United",
    away: "Fleetwood Town",
    homeScore: 0,
    awayScore: 1,
    minutes: 0,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0
  }, "Ben Brereton Díaz", "en"), /unused substitute/);
});
