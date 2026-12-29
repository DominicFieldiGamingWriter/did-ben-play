import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  formatPlayerOddsPrice,
  playerOddsPricesForNextMatch,
  readStoredPlayerOddsPrice,
  storedPlayerOddsApplyToNextMatch
} from "../lib/player-odds-display.ts";

const storedOdds = {
  event_id: "1108627",
  sport_key: "soccer_championship",
  match: "Burnley vs Sheffield United",
  commence_time: "2027-01-01T17:30:00Z",
  updated_at: "2026-12-29T22:34:32.207Z",
  markets: {
    first_goalscorer: { price: 9.38, bookmaker_count: 2 },
    anytime_goalscorer: { price: 3.88, bookmaker_count: 2 },
    to_be_booked: { price: 5, bookmaker_count: 1 },
    player_to_assist: { price: null, bookmaker_count: 0 }
  }
};

test("reads aggregated PropLine player odds and formats missing markets as unavailable", () => {
  assert.equal(readStoredPlayerOddsPrice(storedOdds, "first_goalscorer"), 9.38);
  assert.equal(readStoredPlayerOddsPrice(storedOdds, "to_be_booked"), 5);
  assert.equal(readStoredPlayerOddsPrice(storedOdds, "player_to_assist"), null);
  assert.equal(formatPlayerOddsPrice(9.38, "N/A"), "9.38");
  assert.equal(formatPlayerOddsPrice(5, "N/D"), "5.00");
  assert.equal(formatPlayerOddsPrice(null, "N/A"), "N/A");
  assert.equal(formatPlayerOddsPrice(null, "N/D"), "N/D");
});

test("applies stored player odds only to the matching next fixture", () => {
  assert.equal(
    storedPlayerOddsApplyToNextMatch(
      storedOdds,
      "Burnley vs Sheffield United",
      "2027-01-01T17:30:00+00:00"
    ),
    true
  );
  assert.equal(
    storedPlayerOddsApplyToNextMatch(
      storedOdds,
      "Chile vs Peru",
      "2027-03-20T00:00:00Z"
    ),
    false
  );
});

test("keeps all four player-odds markets when some or all prices are missing", () => {
  assert.deepEqual(
    playerOddsPricesForNextMatch(
      storedOdds,
      "Burnley vs Sheffield United",
      "2027-01-01T17:30:00Z"
    ),
    {
      first_goalscorer: 9.38,
      anytime_goalscorer: 3.88,
      to_be_booked: 5,
      player_to_assist: null
    }
  );

  assert.deepEqual(
    playerOddsPricesForNextMatch(null, "Burnley vs Sheffield United", "2027-01-01T17:30:00Z"),
    {
      first_goalscorer: null,
      anytime_goalscorer: null,
      to_be_booked: null,
      player_to_assist: null
    }
  );
});

test("homepage player odds tiles and CTA use the existing BetWinner affiliate link", () => {
  const homepage = readFileSync(new URL("../app/ben-play-page.tsx", import.meta.url), "utf8");
  const card = readFileSync(new URL("../app/player-odds-card.tsx", import.meta.url), "utf8");

  assert.match(homepage, /<PlayerOddsCard[\s\S]*affiliateUrl=\{BEN_AFFILIATE_URL\}/);
  assert.match(homepage, /https:\/\/bw-prm\.com\/generic-sport\/\?p=%2Fregistration%2F&s1=didbenplay&s2=ben-bet-button&id=3tre/);
  assert.match(card, /href=\{href\}/);
  assert.match(card, /href=\{affiliateUrl\}/);
  assert.match(card, /target="_blank"/);
  assert.match(card, /rel="noopener noreferrer"/);
  assert.doesNotMatch(card, /playerOddsFootnote/);
  assert.doesNotMatch(card, /Aggregated decimal odds/);
  assert.doesNotMatch(card, /Cuotas decimales promedio/);
  assert.doesNotMatch(homepage, /marketAsianHandicap/);
  assert.doesNotMatch(homepage, /marketDrawNoBet/);
});
