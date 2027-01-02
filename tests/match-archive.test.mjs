import test from "node:test";
import assert from "node:assert/strict";
import { classifyAppearance, deriveMinutes, previousClubCandidates, pruneSeasonArchive, recordNeedsAppearanceRewrite, selectSouthamptonFirstTeam } from "../lib/match-archive-logic.ts";
import { mergeMatchRecords } from "../lib/match-record.ts";
import { readFileSync } from "node:fs";
import { displayCompetitionName, displayTeamName } from "../lib/match-display.ts";
import { buildMatchSummary, repairArchivedMatchRecord } from "../lib/match-record.ts";
import {
  getVerifiedSouthamptonFinishedFixtures,
  mergePreviousClubFixtures
} from "../lib/southampton-previous-club-fixtures.ts";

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
    appearanceVersion: 2,
    competition: "Championship"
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
    appearanceVersion: 5,
    trackedTeam: "Sheffield United",
    opponent: "West Ham United",
    competition: "Championship"
  }), false);
  assert.equal(recordNeedsAppearanceRewrite({
    id: 4911101,
    played: true,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    minutes: 1,
    statusType: "substitute",
    appearanceVersion: 5,
    trackedTeam: "Southampton Xi",
    opponent: "",
    competition: "Championship"
  }), true);
});

test("reads a parent club from the player profile and ignores the current club", () => {
  const clubs = previousClubCandidates({
    parent_team: { id: 10, name: "Southampton" },
    team: { id: 20, name: "Sheffield United" }
  }, 20);
  assert.deepEqual(clubs, [{ teamId: 10, teamName: "Southampton", teamType: "previous_club" }]);
});

test("keeps early current-club absences and previous-club matches until the loan, then drops later previous-club rows", () => {
  const sources = [
    { teamId: 20, teamName: "Sheffield United", teamType: "club" },
    { teamId: 10, teamName: "Southampton", teamType: "previous_club" }
  ];
  const records = [
    { id: 1, home: "Watford", away: "Southampton", trackedTeam: "Southampton", kickoff: "2026-08-16T12:00:00Z", played: true, started: false, statusType: "substitute" },
    { id: 2, home: "Sheffield United", away: "Birmingham City", trackedTeam: "Sheffield United", kickoff: "2026-08-15T12:00:00Z", played: false, started: false, statusType: "not_selected" },
    { id: 3, home: "Cardiff City", away: "Sheffield United", trackedTeam: "Sheffield United", kickoff: "2026-08-29T12:00:00Z", played: true, started: true, statusType: "started" },
    { id: 4, home: "Southampton", away: "Stoke City", trackedTeam: "Southampton", kickoff: "2026-09-01T12:00:00Z", played: false, started: false, statusType: "not_selected" }
  ];
  const pruned = pruneSeasonArchive(records, sources).map((record) => record.id);
  assert.deepEqual(pruned, [3, 1, 2]);
});

test("uses verified Southampton fallbacks only when the feed is missing the same fixture", () => {
  const fallbacks = getVerifiedSouthamptonFinishedFixtures("2026-07-01T00:00:00.000Z");
  assert.equal(fallbacks.length, 4);
  const merged = mergePreviousClubFixtures([
    {
      id: 9001,
      kickoff_at: "2026-08-16T12:30:00.000Z",
      home: { name: "Watford" },
      away: { name: "Southampton" }
    }
  ], fallbacks);
  assert.equal(merged.length, 4);
  assert.equal(merged.some((fixture) => fixture.id === 9001), true);
  assert.equal(merged.some((fixture) => fixture.id === 4911101), false);
});

test("backfill write merges fresh completed matches by fixture ID", () => {
  const latest = [{
    id: 214253,
    slug: "2026-12-29-derby-county-vs-sheffield-united-214253",
    kickoff: "2026-12-29T19:45:00.000Z",
    home: "Derby County",
    away: "Sheffield United",
    homeScore: 2,
    awayScore: 2,
    competition: "Championship",
    trackedTeam: "Sheffield United",
    opponent: "Derby County",
    played: true,
    started: true,
    minutes: 90,
    goals: 1,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    appearanceSummary: "Started. Played 90 mins.",
    statusType: "started",
    appearanceVersion: 5
  }, {
    id: 587775,
    slug: "2026-09-30-usa-vs-chile-587775",
    kickoff: "2026-09-30T00:00:00.000Z",
    home: "USA",
    away: "Chile",
    homeScore: 4,
    awayScore: 2,
    competition: "International Friendly Games",
    trackedTeam: "Chile",
    opponent: "USA",
    played: true,
    started: true,
    minutes: 90,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    appearanceSummary: "Started. Played 90 mins.",
    statusType: "started",
    appearanceVersion: 4
  }];
  const rewritten = [{ ...latest[1], appearanceVersion: 5, opponent: "USA" }];
  const merged = mergeMatchRecords([...latest, ...rewritten]);
  assert.equal(merged.find((row) => row.id === 214253)?.appearanceVersion, 5);
  assert.equal(merged.find((row) => row.id === 587775)?.appearanceVersion, 5);

  const storedCorrection = {
    ...latest[0],
    minutes: 88,
    appearanceSummary: "Started. Subbed off. Played 88 mins.",
    archivedAt: "2027-01-02T00:10:00.000Z"
  };
  const olderCopy = {
    ...latest[0],
    minutes: 90,
    appearanceSummary: "Started. Played 90 mins.",
    archivedAt: "2027-01-02T00:01:00.000Z"
  };
  const preferred = mergeMatchRecords([storedCorrection, olderCopy]).find((row) => row.id === 214253);
  assert.equal(preferred?.minutes, 88);
  assert.equal(preferred?.archivedAt, "2027-01-02T00:10:00.000Z");
});

test("full refresh preserves excluded friendly matches", () => {
  const refresh = readFileSync(new URL("../lib/refresh.ts", import.meta.url), "utf8");
  assert.match(refresh, /excluded_friendly_matches:\s*Array\.isArray\(existingPlayerStatus\.excluded_friendly_matches\)/);
  assert.match(refresh, /mergeBackfillMatches\(latestStatus\.completed_matches, payload\.player_status\.completed_matches\)/);
  assert.match(refresh, /\.eq\("updated_at", latest\.updated_at\)/);
});

test("fixture source listing failures stay in remaining", () => {
  const archive = readFileSync(new URL("../lib/match-archive.ts", import.meta.url), "utf8");
  assert.match(archive, /failedSources\.push/);
  assert.match(archive, /failedSources\.length/);
});

test("translates country and competition names in Spanish and leaves English unchanged", () => {
  assert.equal(displayTeamName("Mexico", "es-cl"), "México");
  assert.equal(displayTeamName("USA", "es-cl"), "EE. UU.");
  assert.equal(displayTeamName("Canada", "es-cl"), "Canadá");
  assert.equal(displayTeamName("Colombia", "es-cl"), "Colombia");
  assert.equal(displayTeamName("Mexico", "en-uk"), "Mexico");
  assert.equal(displayTeamName("USA", "en-uk"), "USA");
  assert.equal(displayTeamName("Canada", "en-uk"), "Canada");
  assert.equal(displayCompetitionName("EFL Cup", "es-cl"), "Copa de la Liga");
  assert.equal(displayCompetitionName("Carabao Cup", "es-cl"), "Copa de la Liga");
  assert.equal(displayCompetitionName("Championship", "es-cl"), "Championship");
  assert.equal(displayCompetitionName("EFL Cup", "en-uk"), "Carabao Cup");
  assert.equal(displayCompetitionName("Carabao Cup", "en-uk"), "Carabao Cup");
  assert.equal(displayCompetitionName("International Friendly Games", "es-cl"), "Amistoso internacional");
  assert.equal(displayCompetitionName("International Friendly Games", "en-uk"), "International friendly");
});

test("selects the Southampton first team and ignores XI, youth and women's sides", () => {
  const selected = selectSouthamptonFirstTeam([
    { id: 1, name: "Southampton Xi" },
    { id: 2, name: "Southampton U21" },
    { id: 3, name: "Southampton U23" },
    { id: 4, name: "Southampton Women" },
    { id: 5, name: "Southampton" }
  ]);
  assert.equal(selected?.id, 5);
  assert.equal(selected?.name, "Southampton");
});

test("repairs Southampton Xi archive rows so the opponent line can render", () => {
  const repaired = repairArchivedMatchRecord({
    id: 4911101,
    slug: "2026-08-16-watford-vs-southampton-4911101",
    kickoff: "2026-08-16T12:30:00.000Z",
    home: "Watford",
    away: "Southampton",
    homeScore: 2,
    awayScore: 1,
    competition: "Championship",
    trackedTeam: "Southampton Xi",
    opponent: "",
    played: true,
    started: false,
    minutes: 1,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    appearanceSummary: "Came off the bench · 1 mins",
    statusType: "substitute"
  });
  assert.equal(repaired.trackedTeam, "Southampton");
  assert.equal(repaired.opponent, "Watford");
  const untouched = repairArchivedMatchRecord({
    ...repaired,
    id: 214172,
    slug: "2026-11-24-sheffield-united-vs-southampton-214172",
    kickoff: "2026-11-24T19:45:00.000Z",
    home: "Sheffield United",
    away: "Southampton",
    trackedTeam: "Sheffield United",
    opponent: "Southampton"
  });
  assert.equal(untouched.trackedTeam, "Sheffield United");
  assert.equal(untouched.opponent, "Southampton");
  assert.match(buildMatchSummary(repaired, "Ben Brereton Díaz", "en"), /1 min/);
  assert.doesNotMatch(buildMatchSummary(repaired, "Ben Brereton Díaz", "en"), /1 mins/);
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
