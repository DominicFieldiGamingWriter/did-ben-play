import test from "node:test";
import assert from "node:assert/strict";
import { getFixtureLifecycleState, isCancelledFixture, isFinalFixture, isLiveFixture, isFixtureInLineupWindow, isSelectionForFixtureInstance, wasFixtureCancelled } from "../lib/fixture-lifecycle.ts";
const now = Date.parse("2026-11-28T15:00:00Z");

test("scheduled and team-sheet-confirmed are distinct states", () => {
  const fixture = { id: 214184, status: "notstarted", date: "2026-11-28T18:00:00Z" };
  assert.equal(getFixtureLifecycleState(fixture, null, now), "scheduled");
  assert.equal(getFixtureLifecycleState(fixture, { status: "confirmed_start", lineup_fixture_id: 214184 }, now), "team_sheet_confirmed");
});
test("live state supersedes pre-match selection", () => {
  const fixture = { id: 214184, status: "1st_half", home_score: 0, away_score: 1 };
  assert.equal(isLiveFixture(fixture), true);
  assert.equal(getFixtureLifecycleState(fixture, { status: "confirmed_start", lineup_fixture_id: 214184 }, now), "live");
});
test("final status requires actual scores and does not convert null to zero", () => {
  assert.equal(isFinalFixture({ id: 214184, status: "finished", home_score: 0, away_score: 1 }, 214184), true);
  assert.equal(isFinalFixture({ id: 214184, status: "finished", home_score: null, away_score: null }, 214184), false);
  assert.equal(getFixtureLifecycleState({ id: 214184, status: "finished", home_score: 0, away_score: 1 }, null, now), "finished");
});
test("cancelled, postponed and abandoned are terminal", () => {
  for (const status of ["cancelled", "postponed", "abandoned"]) {
    const fixture = { id: 214184, status, date: "2026-11-28T15:00:00Z" };
    assert.equal(isCancelledFixture(fixture), true);
    assert.equal(getFixtureLifecycleState(fixture, { status: "confirmed_start", lineup_fixture_id: 214184 }, now), "cancelled");
  }
});

import { isFixtureInLineupWindow, wasFixtureCancelled } from "../lib/fixture-lifecycle.ts";

test("lineup window ignores an old first fixture but accepts a later eligible fixture", () => {
  const outsideWindow = { id: 100, status: "notstarted", date: "2026-11-28T13:05:00Z" };
  const insideWindow = { id: 101, status: "notstarted", date: "2026-11-28T15:30:00Z" };
  assert.equal(isFixtureInLineupWindow(outsideWindow, now), false);
  assert.equal(isFixtureInLineupWindow(insideWindow, now), true);
});
test("lineup window excludes cancelled and finished fixtures", () => {
  assert.equal(isFixtureInLineupWindow({ id: 102, status: "postponed", date: "2026-11-28T15:30:00Z" }, now), false);
  assert.equal(isFixtureInLineupWindow({ id: 103, status: "finished", home_score: 0, away_score: 0, date: "2026-11-28T15:30:00Z" }, now), false);
});

test("a postponed fixture can be rechecked when its kickoff changes but its ID stays the same", () => {
  const original = { fixture_id: 214184, kickoff_at: "2026-11-28T15:00:00Z" };
  assert.equal(
    wasFixtureCancelled({ id: 214184, status: "notstarted", date: "2026-11-28T15:00:00Z" }, [original]),
    true
  );
  assert.equal(
    wasFixtureCancelled({ id: 214184, status: "notstarted", date: "2026-12-02T19:00:00Z" }, [original]),
    false
  );
});

test("a confirmed selection is valid only for the same fixture ID and kickoff", () => {
  const status = { lineup_fixture_id: 214184, fixture_kickoff: "2026-11-28T15:00:00Z" };
  assert.equal(isSelectionForFixtureInstance(status, 214184, "2026-11-28T15:00:00Z"), true);
  assert.equal(isSelectionForFixtureInstance(status, 214184, "2026-12-02T19:00:00Z"), false);
  assert.equal(isSelectionForFixtureInstance(status, 999, "2026-11-28T15:00:00Z"), false);
  assert.equal(isSelectionForFixtureInstance({ lineup_fixture_id: 214184 }, 214184, "2026-11-28T15:00:00Z"), false);
});
