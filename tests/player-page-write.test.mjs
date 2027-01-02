import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mergeRefreshWrite } from "../lib/player-page-write.ts";

const archived = {
  id: 214264,
  slug: "2027-01-01-burnley-vs-sheffield-united-214264",
  kickoff: "2027-01-01T17:30:00.000Z",
  home: "Burnley",
  away: "Sheffield United",
  homeScore: 4,
  awayScore: 2,
  competition: "Championship",
  trackedTeam: "Sheffield United",
  opponent: "Burnley",
  played: true,
  started: true,
  minutes: 62,
  goals: 0,
  assists: 0,
  yellowCards: 0,
  redCards: 0,
  appearanceSummary: "Started. Subbed off. Played 62 mins.",
  statusType: "started",
  appearanceVersion: 5,
  archivedAt: "2027-01-02T00:40:00.000Z"
};

test("refresh write keeps a newer live fixture and live match after an overlapping update", () => {
  const original = {
    updated_at: "2027-01-02T00:10:00.000Z",
    live_fixture: { id: 214264, current_minute: 12, targeted_checked_at: "2027-01-02T00:10:00.000Z" },
    player_status: {
      live_match: { status: "confirmed_start", lineup_checked_at: "2027-01-02T00:09:00.000Z" },
      completed_matches: [],
      excluded_friendly_matches: [],
      post_match_refresh: { active: true, fixture_id: 214264 },
      fixture_lifecycle: { state: "live", fixture_id: 214264 }
    }
  };
  const payload = {
    live_fixture: original.live_fixture,
    player_status: {
      live_match: original.player_status.live_match,
      completed_matches: [],
      excluded_friendly_matches: [],
      post_match_refresh: original.player_status.post_match_refresh,
      fixture_lifecycle: original.player_status.fixture_lifecycle
    }
  };
  const latest = {
    updated_at: "2027-01-02T00:11:00.000Z",
    live_fixture: { id: 214264, current_minute: 41, targeted_checked_at: "2027-01-02T00:11:00.000Z" },
    player_status: {
      live_match: { status: "confirmed_bench", lineup_checked_at: "2027-01-02T00:11:00.000Z" },
      completed_matches: [archived],
      excluded_friendly_matches: [{ id: 99 }],
      post_match_refresh: { active: true, fixture_id: 214264 },
      fixture_lifecycle: { state: "live", fixture_id: 214264 }
    }
  };

  const merged = mergeRefreshWrite(payload, latest, original);
  assert.equal(merged.live_fixture.current_minute, 41);
  assert.equal(merged.player_status.live_match.status, "confirmed_bench");
  assert.equal(merged.player_status.completed_matches[0].id, 214264);
  assert.equal(merged.player_status.excluded_friendly_matches[0].id, 99);
  assert.equal(merged.player_status.fixture_lifecycle.state, "live");
  assert.ok(Date.parse(merged.updated_at) > 0);
});

test("refresh save keeps a live match cleared at full time", () => {
  const originalLive = { id: 214264, current_minute: 90, targeted_checked_at: "2027-01-02T00:20:00.000Z" };
  const originalMatch = { status: "confirmed_start", lineup_checked_at: "2027-01-02T00:19:00.000Z" };
  const original = {
    updated_at: "2027-01-02T00:20:00.000Z",
    live_fixture: originalLive,
    player_status: {
      live_match: originalMatch,
      fixture_lifecycle: { state: "live", fixture_id: 214264 },
      post_match_refresh: { active: true, fixture_id: 214264 },
      completed_matches: [],
      excluded_friendly_matches: []
    }
  };
  const payload = {
    live_fixture: originalLive,
    player_status: {
      live_match: originalMatch,
      fixture_lifecycle: original.player_status.fixture_lifecycle,
      post_match_refresh: original.player_status.post_match_refresh,
      completed_matches: [],
      excluded_friendly_matches: []
    }
  };
  const latest = {
    updated_at: "2027-01-02T00:21:00.000Z",
    live_fixture: null,
    player_status: {
      live_match: null,
      fixture_lifecycle: { state: "finished", fixture_id: 214264 },
      post_match_refresh: { active: false, completed: true, fixture_id: 214264 },
      completed_matches: [archived],
      excluded_friendly_matches: []
    }
  };

  const merged = mergeRefreshWrite(payload, latest, original);
  assert.equal(merged.live_fixture, null);
  assert.equal(merged.player_status.live_match, null);
  assert.equal(merged.player_status.fixture_lifecycle.state, "finished");
  assert.equal(merged.player_status.post_match_refresh.completed, true);
});

test("archive-only backfill does not let refresh restore older lifecycle fields", () => {
  const original = {
    updated_at: "2027-01-02T00:10:00.000Z",
    live_fixture: { id: 214264, current_minute: 12, targeted_checked_at: "2027-01-02T00:10:00.000Z" },
    player_status: {
      live_match: { status: "confirmed_start", lineup_checked_at: "2027-01-02T00:09:00.000Z" },
      fixture_lifecycle: { state: "live", fixture_id: 214264, updated_at: "2027-01-02T00:10:00.000Z" },
      post_match_refresh: { active: true, fixture_id: 214264, last_checked_at: "2027-01-02T00:10:00.000Z" },
      completed_matches: [],
      excluded_friendly_matches: []
    }
  };
  const payload = {
    live_fixture: original.live_fixture,
    player_status: {
      ...original.player_status,
      completed_matches: []
    }
  };
  const latest = {
    updated_at: "2027-01-02T00:12:00.000Z",
    live_fixture: { id: 214264, current_minute: 12, targeted_checked_at: "2027-01-02T00:10:00.000Z" },
    player_status: {
      live_match: { status: "confirmed_start", lineup_checked_at: "2027-01-02T00:09:00.000Z" },
      fixture_lifecycle: { state: "halftime", fixture_id: 214264, updated_at: "2027-01-02T00:11:30.000Z" },
      post_match_refresh: { active: true, fixture_id: 214264, last_checked_at: "2027-01-02T00:11:30.000Z" },
      completed_matches: [archived],
      excluded_friendly_matches: []
    }
  };

  const merged = mergeRefreshWrite(payload, latest, original);
  assert.equal(merged.live_fixture.current_minute, 12);
  assert.equal(merged.player_status.fixture_lifecycle.state, "halftime");
  assert.equal(merged.player_status.post_match_refresh.last_checked_at, "2027-01-02T00:11:30.000Z");
  assert.equal(merged.player_status.completed_matches[0].id, 214264);
});

test("refresh can publish a live fixture the scheduler has not stored yet", () => {
  const original = {
    live_fixture: null,
    player_status: { live_match: null, fixture_lifecycle: null, post_match_refresh: null, completed_matches: [], excluded_friendly_matches: [] }
  };
  const payload = {
    live_fixture: { id: 214264, status: "live", current_minute: 3 },
    player_status: {
      live_match: { status: "confirmed_start" },
      fixture_lifecycle: { state: "live", fixture_id: 214264 },
      post_match_refresh: { active: true, fixture_id: 214264 },
      completed_matches: [],
      excluded_friendly_matches: []
    }
  };
  const merged = mergeRefreshWrite(payload, original, original);
  assert.equal(merged.live_fixture.id, 214264);
  assert.equal(merged.player_status.fixture_lifecycle.state, "live");
  assert.equal(merged.player_status.post_match_refresh.active, true);
});

test("post-match overlap keeps the finished match in last_fixture", () => {
  const previous = { id: 214200, home: "Watford", away: "Sheffield United", status: "finished" };
  const finished = { id: 214264, home: "Burnley", away: "Sheffield United", status: "finished", home_score: 4, away_score: 2 };
  const original = {
    live_fixture: { id: 214264, status: "live" },
    last_fixture: previous,
    next_fixtures: [{ id: 214300 }],
    player_status: {
      latest_match: { appearance: { played: false } },
      live_match: null,
      fixture_lifecycle: { state: "live", fixture_id: 214264 },
      post_match_refresh: { active: true, fixture_id: 214264 },
      completed_matches: [],
      excluded_friendly_matches: []
    }
  };
  const payload = {
    live_fixture: original.live_fixture,
    last_fixture: previous,
    next_fixtures: original.next_fixtures,
    player_status: { ...original.player_status }
  };
  const latest = {
    live_fixture: null,
    last_fixture: finished,
    next_fixtures: [{ id: 214300 }],
    player_status: {
      latest_match: { appearance: { played: true, minutes: 62 } },
      live_match: null,
      fixture_lifecycle: { state: "finished", fixture_id: 214264 },
      post_match_refresh: { active: false, completed: true, fixture_id: 214264 },
      completed_matches: [archived],
      excluded_friendly_matches: []
    }
  };

  const merged = mergeRefreshWrite(payload, latest, original);
  assert.equal(merged.last_fixture.id, 214264);
  assert.equal(merged.player_status.latest_match.appearance.minutes, 62);
  assert.equal(merged.live_fixture, null);
  assert.equal(merged.player_status.post_match_refresh.completed, true);
  assert.deepEqual(merged.next_fixtures, [{ id: 214300 }]);
});

test("refresh merge preserves a newer player odds refresh record", () => {
  const original = {
    player_status: {
      player_odds_refresh: { last_attempt_at: "2027-01-02T01:00:00Z", daily_remaining: 900 },
      completed_matches: [],
      excluded_friendly_matches: []
    }
  };
  const payload = {
    player_status: {
      player_odds_refresh: { last_attempt_at: "2027-01-02T01:00:00Z", daily_remaining: 900 },
      completed_matches: [],
      excluded_friendly_matches: []
    }
  };
  const latest = {
    player_status: {
      player_odds_refresh: { last_attempt_at: "2027-01-02T02:00:00Z", daily_remaining: 880, last_status: 200 },
      completed_matches: [],
      excluded_friendly_matches: []
    }
  };
  const merged = mergeRefreshWrite(payload, latest, original);
  assert.equal(merged.player_status.player_odds_refresh.last_attempt_at, "2027-01-02T02:00:00Z");
  assert.equal(merged.player_status.player_odds_refresh.daily_remaining, 880);
});

test("every player_page writer bumps the row updated_at", () => {
  const refresh = readFileSync(new URL("../lib/refresh.ts", import.meta.url), "utf8");
  const backfill = readFileSync(new URL("../lib/match-archive.ts", import.meta.url), "utf8");
  const jobs = readFileSync(new URL("../lib/football-jobs.ts", import.meta.url), "utf8");
  const trigger = readFileSync(new URL("../supabase/migrations/20270102010000_player_page_touch_updated_at.sql", import.meta.url), "utf8");
  assert.match(refresh, /updated_at: new Date\(\)\.toISOString\(\)|mergeRefreshWrite/);
  assert.match(backfill, /updated_at: nextUpdatedAt/);
  assert.match(jobs, /updated_at: new Date\(\)\.toISOString\(\)/);
  assert.match(jobs, /\.eq\("updated_at", snapshot\.updated_at\)/);
  assert.match(trigger, /before update on public\.player_page/);
  assert.match(trigger, /new\.updated_at = now\(\)/);
});
