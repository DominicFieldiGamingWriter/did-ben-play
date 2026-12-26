import test from "node:test";
import assert from "node:assert/strict";
import { buildBenFacebookPost, getPreMatchFavourite, isNewConfirmedFixture, shouldRetryFailedFacebookPost } from "../lib/facebook-post.ts";

const previous = {
  id: 214197,
  date: "2026-12-02T19:00:00Z",
  status: "finished",
  home_score: 0,
  away_score: 0
};

test("a new final fixture replaces the prior result and is eligible to post", () => {
  const next = {
    id: 214198,
    date: "2026-12-04T20:00:00Z",
    status: "finished",
    home_score: 1,
    away_score: 1
  };
  assert.equal(isNewConfirmedFixture(previous, next), true);
});

test("the same final fixture is not posted again during routine refreshes", () => {
  const same = { ...previous, home_score: 2, away_score: 1 };
  assert.equal(isNewConfirmedFixture(previous, same), false);
});

test("a postponed fixture with the same provider ID but a changed kickoff is a new fixture instance", () => {
  const rearranged = { ...previous, date: "2026-12-09T19:00:00Z", home_score: 1, away_score: 0 };
  assert.equal(isNewConfirmedFixture(previous, rearranged), true);
});

test("initial page population does not back-post an existing historical result", () => {
  const current = { ...previous, home_score: 1, away_score: 0 };
  assert.equal(isNewConfirmedFixture(null, current), false);
});

test("live or scoreless fixtures are never eligible to post", () => {
  assert.equal(isNewConfirmedFixture(previous, { ...previous, status: "2nd_half", home_score: 1, away_score: 0 }), false);
  assert.equal(isNewConfirmedFixture(previous, { ...previous, status: "finished", home_score: null, away_score: null }), false);
});

const closingOddsWestHamFavourite = [
  { market: "1x2", outcome: "HOME", bookmaker_slug: "consensus", closing_decimal_odds: 2.901, closing_at: "2026-12-04T19:50:09Z", decimal_odds: 2.9, updated_at: "2026-12-04T21:50:05Z" },
  { market: "1x2", outcome: "DRAW", bookmaker_slug: "consensus", closing_decimal_odds: 3.319, closing_at: "2026-12-04T19:50:09Z" },
  { market: "1x2", outcome: "AWAY", bookmaker_slug: "consensus", closing_decimal_odds: 2.34, closing_at: "2026-12-04T19:50:09Z", decimal_odds: 2.342, updated_at: "2026-12-04T21:50:05Z" }
];

const westHamDraw = {
  id: 214198,
  date: "2026-12-04T20:00:00Z",
  status: "finished",
  home: { name: "Sheffield United" },
  away: { name: "West Ham United" },
  home_score: 1,
  away_score: 1,
  player_status: { played: true, type: "played", appearance: { started: true, minutes: 97 } }
};

test("pre-match favourite uses the closing prices recorded before kick-off", () => {
  assert.equal(getPreMatchFavourite(closingOddsWestHamFavourite, "2026-12-04T20:00:00Z"), "away");
});

test("does not use odds that only have in-play or post-kick-off evidence", () => {
  const inPlayOnly = [
    { market: "1x2", outcome: "HOME", bookmaker_slug: "consensus", decimal_odds: 2.9, is_live: true, updated_at: "2026-12-04T20:20:00Z" },
    { market: "1x2", outcome: "AWAY", bookmaker_slug: "consensus", decimal_odds: 2.34, is_live: true, updated_at: "2026-12-04T20:20:00Z" }
  ];
  assert.equal(getPreMatchFavourite(inPlayOnly, "2026-12-04T20:00:00Z"), null);
});

test("the new post format reports the favourite draw outcome for Sheffield United v West Ham", () => {
  const post = buildBenFacebookPost(westHamDraw, closingOddsWestHamFavourite);
  assert.equal(
    post.message,
    "Sheffield United 1-1 West Ham United\n\nDid Ben Brereton Díaz play in this game?\n¿Jugó Ben Brereton Díaz en este partido?\n\nVisit www.didbenplay.com to see if he played and how he performed.\nVisita www.didbenplay.com para saber si jugó y cómo le fue.\n\nWest Ham United was the pre-match favourite, but didn't have enough to win. Find out whether or not Ben contributed to this draw.\nWest Ham United era el favorito antes del partido, pero no le alcanzó para ganar. Averigua si Ben aportó en este empate."
  );
  assert.equal(post.link, "https://www.didbenplay.com/");
});

test("the favourite-win outcome is worded correctly", () => {
  const fixture = { ...westHamDraw, home_score: 0, away_score: 1 };
  const post = buildBenFacebookPost(fixture, closingOddsWestHamFavourite);
  assert.match(post.message, /West Ham United was the pre-match favourite and successfully delivered the goods\. But did Ben feature, and how was his performance\?\nWest Ham United era el favorito antes del partido y cumplió con las expectativas\. Pero ¿jugó Ben y cómo fue su rendimiento\?$/);
});

test("the upset outcome names the underdog winner", () => {
  const homeFavourite = [
    { market: "1x2", outcome: "HOME", bookmaker_slug: "consensus", closing_decimal_odds: 1.65, closing_at: "2026-12-04T19:50:00Z" },
    { market: "1x2", outcome: "AWAY", bookmaker_slug: "consensus", closing_decimal_odds: 5.1, closing_at: "2026-12-04T19:50:00Z" }
  ];
  const fixture = { ...westHamDraw, home_score: 0, away_score: 1 };
  const post = buildBenFacebookPost(fixture, homeFavourite);
  assert.match(post.message, /Sheffield United was the pre-match favourite, but West Ham United managed to overcome the odds and win\. But did Ben start, and did he play well\?\nSheffield United era el favorito antes del partido, pero West Ham United logró imponerse contra los pronósticos y ganar\. ¿Fue Ben titular y jugó bien\?$/);
});

test("the odds paragraph is omitted entirely when pre-match odds are unavailable", () => {
  const post = buildBenFacebookPost(westHamDraw, []);
  assert.equal(
    post.message,
    "Sheffield United 1-1 West Ham United\n\nDid Ben Brereton Díaz play in this game?\n¿Jugó Ben Brereton Díaz en este partido?\n\nVisit www.didbenplay.com to see if he played and how he performed.\nVisita www.didbenplay.com para saber si jugó y cómo le fue."
  );
});

test("the odds paragraph is omitted entirely when home and away prices are identical", () => {
  const identicalOdds = [
    { market: "1x2", outcome: "HOME", bookmaker_slug: "consensus", closing_decimal_odds: 2.5, closing_at: "2026-12-04T19:50:09Z" },
    { market: "1x2", outcome: "AWAY", bookmaker_slug: "consensus", closing_decimal_odds: 2.5, closing_at: "2026-12-04T19:50:09Z" }
  ];
  const post = buildBenFacebookPost(westHamDraw, identicalOdds);
  assert.equal(
    post.message,
    "Sheffield United 1-1 West Ham United\n\nDid Ben Brereton Díaz play in this game?\n¿Jugó Ben Brereton Díaz en este partido?\n\nVisit www.didbenplay.com to see if he played and how he performed.\nVisita www.didbenplay.com para saber si jugó y cómo le fue."
  );
});

test("all post permutations include the Chilean Spanish question and website translation", () => {
  const noOdds = buildBenFacebookPost(westHamDraw, []);
  const withOdds = buildBenFacebookPost(westHamDraw, closingOddsWestHamFavourite);

  for (const post of [noOdds, withOdds]) {
    assert.match(post.message, /Did Ben Brereton Díaz play in this game\?/);
    assert.match(post.message, /¿Jugó Ben Brereton Díaz en este partido\?/);
    assert.match(post.message, /Visit www\.didbenplay\.com to see if he played and how he performed\./);
    assert.match(post.message, /Visita www\.didbenplay\.com para saber si jugó y cómo le fue\./);
  }
});

test("the appearance is not guessed from missing player status", () => {
  const post = buildBenFacebookPost(westHamDraw, closingOddsWestHamFavourite);
  assert.match(post.message, /Did Ben Brereton Díaz play in this game\?/);
  assert.doesNotMatch(post.message, /started and played|Goals:|Assists:/);
});


test("a failed Facebook post is retried when the configured Page token changes", () => {
  assert.equal(shouldRetryFailedFacebookPost("failed", "old-fingerprint", "new-fingerprint"), true);
});

test("a legacy failed post without a fingerprint can be retried once under the new logic", () => {
  assert.equal(shouldRetryFailedFacebookPost("failed", null, "current-fingerprint"), true);
});

test("published, pending, and ambiguous posts are not automatically retried", () => {
  assert.equal(shouldRetryFailedFacebookPost("published", "old-fingerprint", "new-fingerprint"), false);
  assert.equal(shouldRetryFailedFacebookPost("pending", "old-fingerprint", "new-fingerprint"), false);
  assert.equal(shouldRetryFailedFacebookPost("needs_review", "old-fingerprint", "new-fingerprint"), false);
});

test("a failed post is not retried repeatedly with the same token", () => {
  assert.equal(shouldRetryFailedFacebookPost("failed", "same-fingerprint", "same-fingerprint"), false);
});
