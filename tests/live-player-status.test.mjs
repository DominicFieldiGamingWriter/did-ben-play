import test from "node:test";
import assert from "node:assert/strict";
import { buildConfirmedLiveLineupEvidence, incidentBelongsToPlayer, resolveLivePlayerCurrentStatus } from "../lib/live-player-status.ts";

test("confirmed starter is retained for the matching fixture when stats are absent", () => {
  const evidence = buildConfirmedLiveLineupEvidence(42, 214184, { status: "confirmed_start", lineup_fixture_id: 214184 });
  assert.equal(evidence.lineupData.status, "confirmed");
  assert.equal(evidence.lineups[0].starting_xi[0].id, 42);
  assert.equal(resolveLivePlayerCurrentStatus({ lineupRole: "starting", minutesPlayed: null }).currentStatus, "started");
});
test("a saved team sheet is never reused for another fixture", () => {
  const evidence = buildConfirmedLiveLineupEvidence(42, 999, { status: "confirmed_start", lineup_fixture_id: 214184 });
  assert.equal(evidence.lineupData.status, "unavailable");
  assert.equal(evidence.lineups.length, 0);
});
test("confirmed substitute without stats is not playing yet", () => {
  const evidence = buildConfirmedLiveLineupEvidence(42, 214184, { status: "confirmed_bench", lineup_fixture_id: 214184 });
  assert.equal(evidence.lineups[0].substitutes[0].id, 42);
  assert.equal(resolveLivePlayerCurrentStatus({ lineupRole: "substitute", minutesPlayed: null }).currentStatus, "not_playing");
});
test("substitution on/off events override the team sheet", () => {
  assert.deepEqual(resolveLivePlayerCurrentStatus({ lineupRole: "substitute", minutesPlayed: null, subbedOnMinute: 61 }),
    { currentStatus: "subbed_on", currentStatusMinute: 61 });
  assert.deepEqual(resolveLivePlayerCurrentStatus({ lineupRole: "starting", minutesPlayed: null, subbedOffMinute: 74 }),
    { currentStatus: "subbed_off", currentStatusMinute: 74 });
});
test("red card takes precedence over other live evidence", () => {
  assert.deepEqual(resolveLivePlayerCurrentStatus({ lineupRole: "starting", minutesPlayed: null, subbedOffMinute: 82, redCardMinute: 79 }),
    { currentStatus: "sent_off", currentStatusMinute: 79 });
});
test("confirmed absence is not left as unknown", () => {
  assert.equal(resolveLivePlayerCurrentStatus({ lineupRole: "unknown", minutesPlayed: null, lineupsConfirmed: true, playerListed: false }).currentStatus, "not_playing");
});


test("a substitution off proves that the player appeared", async () => {
  const { hasCompletedAppearanceEvidence } = await import("../lib/live-player-status.ts");
  assert.equal(hasCompletedAppearanceEvidence({
    lineupRole: "unknown", minutesPlayed: null, subbedOff: true
  }), true);
  assert.equal(hasCompletedAppearanceEvidence({
    lineupRole: "unknown", minutesPlayed: null, subbedOn: true
  }), true);
  assert.equal(hasCompletedAppearanceEvidence({
    lineupRole: "starting", minutesPlayed: null
  }), true);
  assert.equal(hasCompletedAppearanceEvidence({
    lineupRole: "substitute", minutesPlayed: null
  }), false);
});

test("an incomplete refresh cannot erase a previously confirmed appearance", async () => {
  const { shouldPreservePriorCompletedAppearance } = await import("../lib/live-player-status.ts");
  assert.equal(shouldPreservePriorCompletedAppearance(
    { played: true, appearance: { started: true, minutes: 90 } },
    { lineupConfirmed: false, hasAppearanceEvidence: false }
  ), true);
  assert.equal(shouldPreservePriorCompletedAppearance(
    { played: true },
    { lineupConfirmed: true, hasAppearanceEvidence: false }
  ), false);
  assert.equal(shouldPreservePriorCompletedAppearance(
    { played: true },
    { lineupConfirmed: false, hasAppearanceEvidence: true }
  ), false);
  assert.equal(shouldPreservePriorCompletedAppearance(
    { played: false },
    { lineupConfirmed: false, hasAppearanceEvidence: false }
  ), false);
});

test("red-card name fallback requires the full player name, not only a shared surname", () => {
  assert.equal(incidentBelongsToPlayer(42, "Alex Smith", null, "Jordan Smith"), false);
  assert.equal(incidentBelongsToPlayer(42, "Alex Smith", null, "ALEX SMITH"), true);
  assert.equal(incidentBelongsToPlayer(42, "Alex Smith", 42, "A different name"), true);
  assert.equal(incidentBelongsToPlayer(42, "Alex Smith", 43, "A different name"), false);
});
