import test from "node:test";
import assert from "node:assert/strict";
import { parseConsensusFootballOdds } from "../lib/football-odds.ts";

test("parses consensus 1X2, BTTS, Draw No Bet, over/under 2.5 and the most balanced Asian Handicap line", () => {
  const payload = {
    results: [
      { market: "1x2", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: "2.15", updated_at: "2026-12-29T10:00:00Z" },
      { market: "1x2", outcome: "DRAW", bookmaker_slug: "consensus", decimal_odds: 3.2, updated_at: "2026-12-29T10:00:00Z" },
      { market: "1x2", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 3.4, updated_at: "2026-12-29T10:00:00Z" },
      { market: "btts", outcome: "yes", bookmaker_slug: "consensus", decimal_odds: 1.85, updated_at: "2026-12-29T10:05:00Z" },
      { market: "btts", outcome: "no", bookmaker_slug: "consensus", decimal_odds: 1.95, updated_at: "2026-12-29T10:05:00Z" },
      { market: "draw_no_bet", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.52, updated_at: "2026-12-29T10:07:00Z" },
      { market: "draw_no_bet", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 2.35, updated_at: "2026-12-29T10:07:00Z" },
      { market: "over_under_25", line: 1.5, period: "ft", outcome: "over", bookmaker_slug: "consensus", decimal_odds: 1.2 },
      { market: "over_under_25", line: 2.5, period: "ft", outcome: "over", bookmaker_slug: "consensus", decimal_odds: 1.91 },
      { market: "over_under_25", line: 2.5, period: "ft", outcome: "under", bookmaker_slug: "consensus", decimal_odds: 1.93 },
      { market: "asian_handicap", line: -0.25, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.88 },
      { market: "asian_handicap", line: -0.25, period: "ft", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 1.94 },
      { market: "asian_handicap", line: -0.5, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 2.05 },
      { market: "asian_handicap", line: -0.5, period: "ft", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 1.82 }
    ]
  };

  assert.deepEqual(parseConsensusFootballOdds(payload), {
    oneXTwo: { home: 2.15, draw: 3.2, away: 3.4 },
    btts: { yes: 1.85, no: 1.95 },
    drawNoBet: { home: 1.52, away: 2.35 },
    overUnder25: { over: 1.91, under: 1.93 },
    asianHandicap: { line: -0.25, home: 1.88, away: 1.94 },
    updatedAt: "2026-12-29T10:07:00Z"
  });
});

test("accepts the API data wrapper and returns null prices for unavailable markets", () => {
  const result = parseConsensusFootballOdds({
    data: [
      { market: "1x2", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: "1.8" }
    ]
  });

  assert.deepEqual(result.oneXTwo, { home: 1.8, draw: null, away: null });
  assert.deepEqual(result.btts, { yes: null, no: null });
  assert.deepEqual(result.drawNoBet, { home: null, away: null });
  assert.deepEqual(result.overUnder25, { over: null, under: null });
  assert.deepEqual(result.asianHandicap, { line: null, home: null, away: null });
  assert.equal(result.updatedAt, null);
});

test("uses full-time, pre-match rows and ignores first-half, second-half and live prices", () => {
  const result = parseConsensusFootballOdds({
    results: [
      { market: "btts", period: "1h", outcome: "yes", bookmaker_slug: "consensus", decimal_odds: 8.5 },
      { market: "btts", period: "ft", outcome: "yes", bookmaker_slug: "consensus", decimal_odds: 1.9 },
      { market: "btts", period: "2h", outcome: "no", bookmaker_slug: "consensus", decimal_odds: 7.2 },
      { market: "btts", period: "ft", outcome: "no", bookmaker_slug: "consensus", decimal_odds: 1.8 },
      { market: "draw_no_bet", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.5, is_live: true },
      { market: "over_under_25", line: 2.5, period: "1h", outcome: "over", bookmaker_slug: "consensus", decimal_odds: 8.5 },
      { market: "asian_handicap", line: -0.5, period: "1h", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 8.5 },
      { market: "asian_handicap", line: -0.5, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.9, is_live: true }
    ]
  });

  assert.deepEqual(result.btts, { yes: 1.9, no: 1.8 });
  assert.deepEqual(result.drawNoBet, { home: null, away: null });
  assert.deepEqual(result.overUnder25, { over: null, under: null });
  assert.deepEqual(result.asianHandicap, { line: null, home: null, away: null });
});

test("does not use bookmaker-specific prices in place of consensus prices", () => {
  const result = parseConsensusFootballOdds({
    results: [
      { market: "btts", outcome: "yes", bookmaker_slug: "1xbet", decimal_odds: 1.8 },
      { market: "draw_no_bet", outcome: "HOME", bookmaker_slug: "betway", decimal_odds: 1.5 },
      { market: "draw_no_bet", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: null },
      { market: "over_under_25", line: 2.5, outcome: "over", bookmaker_slug: "pinnacle", decimal_odds: 1.8 },
      { market: "asian_handicap", line: -0.5, outcome: "HOME", bookmaker_slug: "1xbet", decimal_odds: 1.7 }
    ]
  });

  assert.deepEqual(result.btts, { yes: null, no: null });
  assert.deepEqual(result.drawNoBet, { home: null, away: null });
  assert.deepEqual(result.overUnder25, { over: null, under: null });
  assert.deepEqual(result.asianHandicap, { line: null, home: null, away: null });
  assert.deepEqual(result.oneXTwo, { home: null, draw: null, away: null });
});

test("picks the most balanced Asian Handicap line instead of the first BSD row", () => {
  const result = parseConsensusFootballOdds({
    results: [
      { market: "asian_handicap", line: -0.25, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 2.83 },
      { market: "asian_handicap", line: -0.25, period: "ft", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 1.42 },
      { market: "asian_handicap", line: 0.25, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.95 },
      { market: "asian_handicap", line: 0.25, period: "ft", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 1.90 }
    ]
  });

  assert.deepEqual(result.asianHandicap, { line: 0.25, home: 1.95, away: 1.9 });
});

test("breaks Asian Handicap balance ties by closeness to 2.00, then by smallest absolute line", () => {
  const closerToTwo = parseConsensusFootballOdds({
    results: [
      { market: "asian_handicap", line: -0.5, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.9 },
      { market: "asian_handicap", line: -0.5, period: "ft", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 1.9 },
      { market: "asian_handicap", line: 0.25, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.95 },
      { market: "asian_handicap", line: 0.25, period: "ft", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 1.95 }
    ]
  });

  assert.deepEqual(closerToTwo.asianHandicap, { line: 0.25, home: 1.95, away: 1.95 });

  const smallerAbsoluteLine = parseConsensusFootballOdds({
    results: [
      { market: "asian_handicap", line: -1, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.91 },
      { market: "asian_handicap", line: -1, period: "ft", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 1.91 },
      { market: "asian_handicap", line: 0, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.91 },
      { market: "asian_handicap", line: 0, period: "ft", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 1.91 }
    ]
  });

  assert.deepEqual(smallerAbsoluteLine.asianHandicap, { line: 0, home: 1.91, away: 1.91 });
});

test("falls back to the first Asian Handicap line when no candidate has both sides", () => {
  const result = parseConsensusFootballOdds({
    results: [
      { market: "asian_handicap", line: -0.25, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.88 },
      { market: "asian_handicap", line: -0.5, period: "ft", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 1.82 }
    ]
  });

  assert.deepEqual(result.asianHandicap, { line: -0.25, home: 1.88, away: null });
});

test("ignores incomplete Asian Handicap lines when a later line has both prices", () => {
  const result = parseConsensusFootballOdds({
    results: [
      { market: "asian_handicap", line: -0.25, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 2.83 },
      { market: "asian_handicap", line: 0.25, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.95 },
      { market: "asian_handicap", line: 0.25, period: "ft", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 1.9 }
    ]
  });

  assert.deepEqual(result.asianHandicap, { line: 0.25, home: 1.95, away: 1.9 });
});
