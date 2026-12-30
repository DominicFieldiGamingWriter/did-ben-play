import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getBenTranslation } from "../lib/ben-language.ts";
import { CTA_ARROW, labelHasCtaArrow, stripCtaArrow } from "../lib/cta-arrow.ts";

test("Player Specials CTA translations keep a single trailing arrow in both languages", () => {
  assert.equal(CTA_ARROW, "→");
  assert.equal(getBenTranslation("en-uk", "playerOddsCta"), "Bet on Ben player markets →");
  assert.equal(getBenTranslation("es-cl", "playerOddsCta"), "Apostar en cuotas de Ben →");
  assert.equal(stripCtaArrow(getBenTranslation("en-uk", "playerOddsCta")), "Bet on Ben player markets");
  assert.equal(stripCtaArrow(getBenTranslation("es-cl", "playerOddsCta")), "Apostar en cuotas de Ben");
});

test("other homepage CTA labels do not already include the arrow", () => {
  for (const language of ["en-uk", "es-cl"]) {
    assert.equal(labelHasCtaArrow(getBenTranslation(language, "betOnNextMatch")), false);
    assert.equal(labelHasCtaArrow(getBenTranslation(language, "betOnCurrentMatch")), false);
  }
});

test("shared CTA arrow is reused on labeled call-to-action buttons only", () => {
  const homepage = readFileSync(new URL("../app/ben-play-page.tsx", import.meta.url), "utf8");
  const card = readFileSync(new URL("../app/player-odds-card.tsx", import.meta.url), "utf8");
  const share = readFileSync(new URL("../app/share-widget.tsx", import.meta.url), "utf8");
  const nav = readFileSync(new URL("../app/site-nav.tsx", import.meta.url), "utf8");
  const footer = readFileSync(new URL("../app/footer-nav.tsx", import.meta.url), "utf8");
  const inner = readFileSync(new URL("../app/inner-page.tsx", import.meta.url), "utf8");
  const stats = readFileSync(new URL("../app/stats-page.tsx", import.meta.url), "utf8");
  const matches = readFileSync(new URL("../app/matches-index.tsx", import.meta.url), "utf8");

  assert.match(card, /<CtaArrow \/>/);
  assert.match(homepage, /betOnNextMatch[\s\S]*<CtaArrow \/>/);
  assert.match(homepage, /betOnCurrentMatch[\s\S]*<CtaArrow \/>/);
  assert.match(share, /FACEBOOK[\s\S]*<CtaArrow \/>/);
  assert.match(share, /X \(TWITTER\)[\s\S]*<CtaArrow \/>/);
  assert.doesNotMatch(nav, /CtaArrow/);
  assert.doesNotMatch(footer, /CtaArrow/);
  assert.doesNotMatch(inner, /CtaArrow/);
  assert.doesNotMatch(stats, /CtaArrow/);
  assert.doesNotMatch(matches, /CtaArrow/);
});
