import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMatchSummary,
  extractMatchRecord,
  findMatchBySlug,
  isIndexableMatch,
  mergeMatchRecords,
  recordsFromSnapshot,
  summariseSeason
} from "../lib/match-record.ts";

const fixture = {
  id: 501,
  date: "2026-12-26T15:00:00Z",
  home: { name: "Sheffield United" },
  away: { name: "Middlesbrough" },
  home_score: 1,
  away_score: 0,
  league: { name: "Championship" },
  tracked_team_name: "Sheffield United",
  incidents: [
    { type: "goal", player_id: 77, player_name: "Ben Brereton Díaz", assist_id: 12 },
    { type: "card", player_id: 77, card_type: "yellow" }
  ],
  player_status: {
    played: true,
    type: "started",
    appearance: { started: true, minutes: 90, summary: "Started. Played 90 mins." }
  }
};

test("extracts an indexable match record from a cached fixture", () => {
  const record = extractMatchRecord(fixture, fixture.player_status, 77);
  assert.equal(isIndexableMatch(record), true);
  assert.equal(record.home, "Sheffield United");
  assert.equal(record.opponent, "Middlesbrough");
  assert.equal(record.minutes, 90);
  assert.equal(record.goals, 1);
  assert.equal(record.yellowCards, 1);
  assert.match(record.slug, /sheffield-united-vs-middlesbrough-501$/);
});

test("skips fixtures without appearance data", () => {
  const thin = extractMatchRecord({
    id: 9,
    date: "2026-12-01T15:00:00Z",
    home: { name: "A" },
    away: { name: "B" }
  });
  assert.equal(isIndexableMatch(thin), false);
});

test("pluralises a single English minute and repairs Southampton opponent rows", () => {
  const repaired = extractMatchRecord({
    id: 4911101,
    date: "2026-08-16T12:30:00Z",
    home: { name: "Watford" },
    away: { name: "Southampton" },
    home_score: 2,
    away_score: 1,
    league: { name: "EFL Cup" },
    tracked_team_name: "Southampton Xi",
    player_status: {
      played: true,
      type: "substitute",
      appearance: { started: false, minutes: 1, summary: "Came off the bench · 1 min" }
    }
  }, null, 6230);
  assert.equal(repaired.trackedTeam, "Southampton");
  assert.equal(repaired.opponent, "Watford");
  assert.equal(repaired.competition, "Carabao Cup");
  assert.match(buildMatchSummary(repaired, "Ben Brereton Díaz", "en"), /Came off the bench · 1 min/);
  assert.doesNotMatch(buildMatchSummary(repaired, "Ben Brereton Díaz", "en"), /1 mins/);
});

test("builds Spanish and English summaries and season totals", () => {
  const record = extractMatchRecord(fixture, fixture.player_status, 77);
  const records = mergeMatchRecords([record]);
  assert.equal(findMatchBySlug(records, record.slug)?.id, 501);
  assert.match(buildMatchSummary(record, "Ben Brereton Díaz", "es"), /Fue titular · 90 min, 1 gol/);
  assert.match(buildMatchSummary(record, "Ben Brereton Díaz", "en"), /Started · 90 mins, 1 goal/);
  assert.deepEqual(summariseSeason(records), {
    matches: 1,
    played: 1,
    started: 1,
    minutes: 90,
    goals: 1,
    assists: 0,
    yellowCards: 1,
    redCards: 0
  });
});

test("never shows goals for a match the player did not play, and repairs contradictory stored records", () => {
  const contradictory = {
    id: 777,
    slug: "2026-12-12-sheffield-united-vs-burnley-777",
    kickoff: "2026-12-12T15:00:00Z",
    home: "Sheffield United",
    away: "Burnley",
    homeScore: 3,
    awayScore: 0,
    competition: "Championship",
    trackedTeam: "Sheffield United",
    opponent: "Burnley",
    played: false,
    started: false,
    minutes: 0,
    goals: 1,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    appearanceSummary: "Not in the squad.",
    statusType: "not_selected"
  };
  const summary = buildMatchSummary(contradictory, "Ben Brereton Díaz", "en");
  assert.match(summary, /1 goal/);
  assert.doesNotMatch(summary, /not in the squad/i);
  assert.doesNotMatch(summary, /Recorded 0 minutes/);
});

test("reads the latest cached fixture from a player page snapshot", () => {
  const records = recordsFromSnapshot({
    player_id: 77,
    last_fixture: fixture,
    player_status: { latest_match: fixture.player_status, completed_matches: [] }
  });
  assert.equal(records.length, 1);
  assert.equal(records[0].id, 501);
});

test("counts a latest-match assist when the feed stores Ben's name without an id", () => {
  const assisted = {
    ...fixture,
    incidents: [
      { type: "goal", player_id: 12, player_name: "P. Bamford", assist_id: null, assist_name: "B. Brereton Díaz" }
    ]
  };
  const records = recordsFromSnapshot({
    player_id: 77,
    player_name: "Ben Brereton Díaz",
    last_fixture: assisted,
    player_status: { latest_match: assisted.player_status, completed_matches: [] }
  });
  assert.equal(records[0].assists, 1);
  assert.equal(records[0].goals, 0);
});
