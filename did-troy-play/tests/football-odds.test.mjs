import test from "node:test";
import assert from "node:assert/strict";
import { parseConsensusFootballOdds } from "../lib/football-odds.ts";
import { getTroyTranslation } from "../lib/troy-language.ts";

test("parses consensus 1X2, BTTS, Draw No Bet, over/under 2.5 and the first Asian Handicap line", () => {
  const payload = { results: [
    { market: "1x2", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: "2.15", updated_at: "2026-12-29T10:00:00Z" },
    { market: "1x2", outcome: "DRAW", bookmaker_slug: "consensus", decimal_odds: 3.2, updated_at: "2026-12-29T10:00:00Z" },
    { market: "1x2", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 3.4, updated_at: "2026-12-29T10:00:00Z" },
    { market: "btts", outcome: "yes", bookmaker_slug: "consensus", decimal_odds: 1.85 },
    { market: "btts", outcome: "no", bookmaker_slug: "consensus", decimal_odds: 1.95 },
    { market: "draw_no_bet", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.52 },
    { market: "draw_no_bet", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 2.35 },
    { market: "over_under_25", line: 1.5, period: "ft", outcome: "over", bookmaker_slug: "consensus", decimal_odds: 1.2 },
    { market: "over_under_25", line: 2.5, period: "ft", outcome: "over", bookmaker_slug: "consensus", decimal_odds: 1.91 },
    { market: "over_under_25", line: 2.5, period: "ft", outcome: "under", bookmaker_slug: "consensus", decimal_odds: 1.93 },
    { market: "asian_handicap", line: -0.25, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.88 },
    { market: "asian_handicap", line: -0.25, period: "ft", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 1.94 },
    { market: "asian_handicap", line: -0.5, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 2.05 },
    { market: "asian_handicap", line: -0.5, period: "ft", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 1.82 }
  ] };
  assert.deepEqual(parseConsensusFootballOdds(payload), {
    oneXTwo: { home: 2.15, draw: 3.2, away: 3.4 },
    btts: { yes: 1.85, no: 1.95 },
    drawNoBet: { home: 1.52, away: 2.35 },
    overUnder25: { over: 1.91, under: 1.93 },
    asianHandicap: { line: -0.25, home: 1.88, away: 1.94 },
    updatedAt: "2026-12-29T10:00:00Z"
  });
});

test("accepts the data wrapper and returns null prices when markets are unavailable", () => {
  const result = parseConsensusFootballOdds({ data: [
    { market: "1x2", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: "1.8" }
  ] });
  assert.deepEqual(result.oneXTwo, { home: 1.8, draw: null, away: null });
  assert.deepEqual(result.btts, { yes: null, no: null });
  assert.deepEqual(result.drawNoBet, { home: null, away: null });
  assert.deepEqual(result.overUnder25, { over: null, under: null });
  assert.deepEqual(result.asianHandicap, { line: null, home: null, away: null });
  assert.equal(result.updatedAt, null);
});

test("ignores in-play, first-half and non-consensus rows", () => {
  const result = parseConsensusFootballOdds({ results: [
    { market: "btts", period: "1h", outcome: "yes", bookmaker_slug: "consensus", decimal_odds: 8.5 },
    { market: "btts", period: "ft", outcome: "yes", bookmaker_slug: "consensus", decimal_odds: 1.9 },
    { market: "btts", period: "ft", outcome: "no", bookmaker_slug: "consensus", decimal_odds: 1.8 },
    { market: "draw_no_bet", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.5, is_live: true },
    { market: "over_under_25", line: 2.5, period: "1h", outcome: "over", bookmaker_slug: "consensus", decimal_odds: 8.5 },
    { market: "asian_handicap", line: -0.5, period: "1h", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 8.5 },
    { market: "asian_handicap", line: -0.5, period: "ft", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 1.9, is_live: true },
    { market: "asian_handicap", line: -0.5, period: "ft", outcome: "HOME", bookmaker_slug: "1xbet", decimal_odds: 1.7 }
  ] });
  assert.deepEqual(result.btts, { yes: 1.9, no: 1.8 });
  assert.deepEqual(result.drawNoBet, { home: null, away: null });
  assert.deepEqual(result.overUnder25, { over: null, under: null });
  assert.deepEqual(result.asianHandicap, { line: null, home: null, away: null });
});

test("uses Chilean Spanish sportsbook terms and English equivalents", () => {
  assert.equal(getTroyTranslation("es-cl", "marketBTTS"), "AMBOS EQUIPOS ANOTAN");
  assert.equal(getTroyTranslation("es-cl", "marketDrawNoBet"), "SIN EMPATE (DNB)");
  assert.equal(getTroyTranslation("es-cl", "marketOverUnder25"), "MÁS/MENOS 2,5 GOLES");
  assert.equal(getTroyTranslation("es-cl", "marketAsianHandicap"), "HÁNDICAP ASIÁTICO");
  assert.equal(getTroyTranslation("es-cl", "oddsHome"), "LOCAL");
  assert.equal(getTroyTranslation("es-cl", "oddsAway"), "VISITA");
  assert.equal(getTroyTranslation("es-cl", "oddsYes"), "SÍ");
  assert.equal(getTroyTranslation("es-cl", "oddsNo"), "NO");
  assert.equal(getTroyTranslation("es-cl", "oddsOver"), "MÁS DE");
  assert.equal(getTroyTranslation("es-cl", "oddsUnder"), "MENOS DE");
  assert.equal(getTroyTranslation("en-uk", "marketDrawNoBet"), "DRAW NO BET");
});
