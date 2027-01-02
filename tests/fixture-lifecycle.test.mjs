import test from "node:test";
import assert from "node:assert/strict";
import { getFixtureLifecycleState, isCancelledFixture, isFinalFixture, isLiveFixture, isFixtureInLineupWindow, isSelectionForFixtureInstance, wasFixtureCancelled, createPostMatchRefreshMonitor, isSameFixtureInstance, isAwaitingFinalStatus, getPostMatchRetryDelayMs, isPostMatchRetryDue, normaliseFixtureStatus, LIVE_FIXTURE_MAX_AGE_MS, AWAITING_FINAL_AFTER_MS, EXTRA_TIME_AWAITING_FINAL_AFTER_MS } from "../lib/fixture-lifecycle.ts";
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
test("period HT, 2T and FT advance a lagging provider status", () => {
  assert.equal(normaliseFixtureStatus({ status: "1st_half", period: "HT" }), "halftime");
  assert.equal(normaliseFixtureStatus({ status: "halftime", period: "2T" }), "2ndhalf");
  assert.equal(normaliseFixtureStatus({ status: "2nd_half", period: "FT" }), "finished");
  assert.equal(normaliseFixtureStatus({ status: "1st_half", period: "1T" }), "1sthalf");
  assert.equal(isLiveFixture({ id: 214264, status: "1st_half", period: "HT", date: "2026-11-28T14:00:00Z" }, now), true);
  assert.equal(isFinalFixture({ id: 214264, status: "2nd_half", period: "FT", home_score: 0, away_score: 2 }, 214264), true);
});
test("FT period does not override stopped statuses", () => {
  for (const status of ["cancelled", "postponed", "abandoned", "suspended", "interrupted"]) {
    assert.equal(normaliseFixtureStatus({ status, period: "FT" }), status.replace(/[^a-z0-9]/g, ""));
    assert.equal(isFinalFixture({ id: 214264, status, period: "FT", home_score: 1, away_score: 0 }, 214264), false);
  }
});
test("extra time and penalties stay live and do not archive on FT", () => {
  assert.equal(normaliseFixtureStatus({ status: "2nd_half", period: "ET" }), "extratime");
  assert.equal(normaliseFixtureStatus({ status: "extra_time", period: "FT" }), "extratime");
  assert.equal(normaliseFixtureStatus({ status: "extratime", period: "ETHT" }), "extratime");
  assert.equal(normaliseFixtureStatus({ status: "penalties", period: "FT" }), "penaltyshootout");
  assert.equal(isLiveFixture({ id: 1, status: "extratime", date: "2026-11-28T10:00:00Z" }, now), true);
  assert.equal(isLiveFixture({ id: 1, status: "penalties", date: "2026-11-28T10:00:00Z" }, now), true);
  assert.equal(isFinalFixture({ id: 1, status: "extratime", period: "FT", home_score: 1, away_score: 1 }, 1), false);
  assert.equal(isFinalFixture({ id: 1, status: "penalties", period: "FT", home_score: 1, away_score: 1 }, 1), false);
  assert.equal(isFinalFixture({ id: 1, status: "AET", home_score: 2, away_score: 1 }, 1), true);
  assert.equal(isFinalFixture({ id: 1, status: "AP", home_score: 2, away_score: 1 }, 1), true);
  assert.equal(normaliseFixtureStatus({ status: "extratime", period: "AET" }), "aet");
  assert.equal(normaliseFixtureStatus({ status: "penalties", period: "AP" }), "ap");
});
test("a stuck live status expires about 4 hours after kick-off", () => {
  const fixture = { id: 214184, status: "1st_half", date: "2026-11-28T10:59:00Z" };
  assert.equal(isLiveFixture(fixture, now), false);
  assert.equal(isLiveFixture({ ...fixture, date: "2026-11-28T11:01:00Z" }, now), true);
  assert.equal(LIVE_FIXTURE_MAX_AGE_MS, 4 * 60 * 60 * 1000);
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


test("monitor state is preserved only for the same fixture ID and kickoff", () => {
  const kickoff = "2026-11-28T15:00:00Z";
  const existing = { fixture_id: 214184, kickoff_at: kickoff, active: true, completed: false,
    started_at: "2026-11-28T15:01:00Z", last_checked_at: "2026-11-28T17:00:00Z",
    attempts: 4, awaiting_final_attempts: 2, next_check_at: "2026-11-28T17:15:00Z" };
  assert.equal(isSameFixtureInstance(existing, 214184, kickoff), true);
  const result = createPostMatchRefreshMonitor(existing, { id: 214184, date: kickoff, status: "2nd_half" }, "2026-11-28T17:01:00Z");
  assert.equal(result.attempts, 4);
  assert.equal(result.awaiting_final_attempts, 2);
  assert.equal(result.started_at, existing.started_at);
});
test("new kickoff or fixture ID resets all per-fixture monitor state", () => {
  const existing = { fixture_id: 214184, kickoff_at: "2026-11-28T15:00:00Z", active: true,
    started_at: "2026-11-28T15:01:00Z", last_checked_at: "2026-11-28T18:00:00Z",
    next_check_at: "2026-11-28T18:15:00Z", completed_at: "2026-11-28T19:00:00Z",
    cancelled_at: "2026-11-28T19:00:00Z", attempts: 52, awaiting_final_attempts: 9, last_error: "old error" };
  const moved = createPostMatchRefreshMonitor(existing, { id: 214184, date: "2026-12-02T19:00:00Z" }, "2026-12-02T19:01:00Z");
  assert.equal(moved.attempts, 0); assert.equal(moved.awaiting_final_attempts, 0);
  assert.equal(moved.started_at, "2026-12-02T19:01:00Z");
  assert.equal(moved.last_checked_at, null); assert.equal(moved.next_check_at, null);
  assert.equal(moved.completed_at, null); assert.equal(moved.cancelled_at, null); assert.equal(moved.last_error, null);
  const different = createPostMatchRefreshMonitor(existing, { id: 999, date: "2026-11-28T15:00:00Z" }, "2026-11-28T15:01:00Z");
  assert.equal(different.attempts, 0); assert.equal(different.fixture_id, 999);
});
test("monitor timestamps predating kickoff detect stale persisted records", () => {
  const kickoff = "2026-11-28T15:00:00Z";
  const stale = { fixture_id: 214184, kickoff_at: kickoff, active: true, attempts: 52,
    started_at: "2026-11-21T15:06:12Z", completed_at: "2026-11-25T00:00:23Z" };
  assert.equal(isSameFixtureInstance(stale, 214184, kickoff), false);
  const reset = createPostMatchRefreshMonitor(stale, { id: 214184, date: kickoff }, "2026-11-29T09:00:00Z");
  assert.equal(reset.attempts, 0); assert.equal(reset.completed_at, null);
  assert.equal(reset.started_at, "2026-11-29T09:00:00Z");
});
test("awaiting-final requires stale live status with no match progress", () => {
  const kickoff = "2026-11-28T15:00:00Z";
  const previous = { id: 214184, date: kickoff, status: "2nd_half", home_score: 0, away_score: 1, current_minute: 90, incidents: [] };
  const now = Date.parse("2026-11-28T18:00:00Z");
  assert.equal(isAwaitingFinalStatus({ ...previous }, kickoff, now, previous), true);
  assert.equal(isAwaitingFinalStatus({ ...previous, current_minute: 91 }, kickoff, now, previous), false);
  assert.equal(isAwaitingFinalStatus({ ...previous, home_score: 1 }, kickoff, now, previous), false);
  assert.equal(isAwaitingFinalStatus({ ...previous, status: "finished" }, kickoff, now, previous), false);
  assert.equal(isAwaitingFinalStatus({ ...previous }, kickoff, Date.parse("2026-11-28T17:00:00Z"), previous), false);
  assert.equal(getPostMatchRetryDelayMs(1), 5 * 60 * 1000);
  assert.equal(getPostMatchRetryDelayMs(3), 5 * 60 * 1000);
  assert.equal(getPostMatchRetryDelayMs(6), 5 * 60 * 1000);
  assert.equal(isPostMatchRetryDue({ next_check_at: "2026-11-28T18:15:00Z" }, now), false);
  assert.equal(isPostMatchRetryDue({ next_check_at: "2026-11-28T17:55:00Z" }, now), true);
  // Allow the scheduled five-minute run to pick up a deadline just after its cron tick.
  assert.equal(isPostMatchRetryDue({ next_check_at: "2026-11-28T18:00:30Z" }, now), true);
  assert.equal(isPostMatchRetryDue({ next_check_at: "2026-11-28T18:01:01Z" }, now), false);
  assert.equal(isPostMatchRetryDue({ last_checked_at: "2026-11-28T17:56:00Z" }, now), false);
  assert.equal(isPostMatchRetryDue({ last_checked_at: "2026-11-28T17:54:00Z" }, now), true);
});


test("ordinary fixtures enter awaiting-final after 125 minutes only when there is no progress", () => {
  const kickoff = "2026-11-28T15:00:00Z";
  const previous = { id: 214184, date: kickoff, status: "2nd_half", home_score: 0, away_score: 1, current_minute: 90, incidents: [] };
  assert.equal(AWAITING_FINAL_AFTER_MS, 125 * 60 * 1000);
  assert.equal(isAwaitingFinalStatus(previous, kickoff, Date.parse("2026-11-28T17:04:00Z"), previous), false);
  assert.equal(isAwaitingFinalStatus(previous, kickoff, Date.parse("2026-11-28T17:05:00Z"), previous), true);
  assert.equal(isAwaitingFinalStatus({ ...previous, current_minute: 91 }, kickoff, Date.parse("2026-11-28T17:05:00Z"), previous), false);
  assert.equal(isAwaitingFinalStatus({ ...previous, current_minute: 89 }, kickoff, Date.parse("2026-11-28T17:05:00Z"), previous), false);
  assert.equal(isAwaitingFinalStatus({ ...previous, away_score: 2 }, kickoff, Date.parse("2026-11-28T17:05:00Z"), previous), false);
  assert.equal(isAwaitingFinalStatus({ ...previous, incidents: [{ type: "goal" }] }, kickoff, Date.parse("2026-11-28T17:05:00Z"), previous), false);
});

test("extra time and penalty shootouts retain a 165-minute awaiting-final safeguard", () => {
  const kickoff = "2026-11-28T15:00:00Z";
  const previous = { id: 214184, date: kickoff, status: "extra_time", home_score: 1, away_score: 1, current_minute: 120, incidents: [] };
  assert.equal(EXTRA_TIME_AWAITING_FINAL_AFTER_MS, 165 * 60 * 1000);
  assert.equal(isAwaitingFinalStatus(previous, kickoff, Date.parse("2026-11-28T17:04:00Z"), previous), false);
  assert.equal(isAwaitingFinalStatus(previous, kickoff, Date.parse("2026-11-28T17:45:00Z"), previous), true);
  const shootout = { ...previous, status: "penalty_shootout" };
  assert.equal(isAwaitingFinalStatus(shootout, kickoff, Date.parse("2026-11-28T17:05:00Z"), shootout), false);
  assert.equal(isAwaitingFinalStatus(shootout, kickoff, Date.parse("2026-11-28T17:45:00Z"), shootout), true);
});
