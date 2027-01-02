import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getBenTranslation } from "../lib/ben-language.ts";

test("English live-box image alt text is translated", () => {
  assert.equal(getBenTranslation("en-uk", "benHappyAlt"), "Happy Ben Brereton Díaz");
  assert.equal(getBenTranslation("en-uk", "benDisappointedAlt"), "Serious Ben Brereton Díaz");
  assert.equal(getBenTranslation("es-cl", "benHappyAlt"), "Ben sonriente");
});

test("Spanish minutes label is singular only for one minute", () => {
  assert.equal(getBenTranslation("es-cl", "minute"), "MINUTO");
  assert.equal(getBenTranslation("es-cl", "minutes"), "MINUTOS");
  const homepage = readFileSync(new URL("../app/ben-play-page.tsx", import.meta.url), "utf8");
  const header = readFileSync(new URL("../app/ben-site-header.tsx", import.meta.url), "utf8");
  assert.match(homepage, /appearance\?\.minutes === 1 \? t\("minute"\) : t\("minutes"\)/);
  assert.match(header, /Ben Brereton Díaz feliz/);
});

test("Chilean Spanish uses natural sportsbook labels for the added football markets", () => {
  assert.equal(getBenTranslation("es-cl", "marketBTTS"), "AMBOS EQUIPOS ANOTAN");
  assert.equal(getBenTranslation("es-cl", "marketDrawNoBet"), "SIN EMPATE (DNB)");
  assert.equal(getBenTranslation("es-cl", "marketOverUnder25"), "MÁS/MENOS 2,5 GOLES");
  assert.equal(getBenTranslation("es-cl", "marketAsianHandicap"), "HÁNDICAP ASIÁTICO");
  assert.equal(getBenTranslation("es-cl", "oddsHome"), "LOCAL");
  assert.equal(getBenTranslation("es-cl", "oddsAway"), "VISITA");
  assert.equal(getBenTranslation("es-cl", "oddsYes"), "SÍ");
  assert.equal(getBenTranslation("es-cl", "oddsNo"), "NO");
  assert.equal(getBenTranslation("es-cl", "oddsOver"), "MÁS DE");
  assert.equal(getBenTranslation("es-cl", "oddsUnder"), "MENOS DE");
});

test("English market labels remain consistent with the Hamza implementation", () => {
  assert.equal(getBenTranslation("en-uk", "marketBTTS"), "BTTS");
  assert.equal(getBenTranslation("en-uk", "marketDrawNoBet"), "DRAW NO BET");
  assert.equal(getBenTranslation("en-uk", "marketOverUnder25"), "OVER/UNDER 2.5");
  assert.equal(getBenTranslation("en-uk", "marketAsianHandicap"), "ASIAN HANDICAP");
  assert.equal(getBenTranslation("en-uk", "oddsYes"), "YES");
  assert.equal(getBenTranslation("en-uk", "oddsNo"), "NO");
});

test("player odds card copy is bilingual and uses N/D or N/A fallbacks", () => {
  assert.equal(getBenTranslation("es-cl", "playerOddsHeading"), "Próximo partido – Especiales del jugador");
  assert.equal(getBenTranslation("es-cl", "playerOddsFirstGoalscorer"), "Primer goleador");
  assert.equal(getBenTranslation("es-cl", "playerOddsAnytimeGoalscorer"), "Goleador en cualquier momento");
  assert.equal(getBenTranslation("es-cl", "playerOddsToBeBooked"), "Amonestado");
  assert.equal(getBenTranslation("es-cl", "playerOddsToAssist"), "Dar una asistencia");
  assert.equal(getBenTranslation("es-cl", "playerOddsUnavailable"), "N/D");
  assert.equal(getBenTranslation("es-cl", "playerOddsCta"), "Apostar en cuotas de Ben →");

  assert.equal(getBenTranslation("en-uk", "playerOddsHeading"), "Next Match – Player Specials");
  assert.equal(getBenTranslation("en-uk", "playerOddsFirstGoalscorer"), "First goalscorer");
  assert.equal(getBenTranslation("en-uk", "playerOddsAnytimeGoalscorer"), "Anytime goalscorer");
  assert.equal(getBenTranslation("en-uk", "playerOddsToBeBooked"), "To be booked");
  assert.equal(getBenTranslation("en-uk", "playerOddsToAssist"), "To assist");
  assert.equal(getBenTranslation("en-uk", "playerOddsUnavailable"), "N/A");
  assert.equal(getBenTranslation("en-uk", "playerOddsCta"), "Bet on Ben player markets →");

  const languageSource = readFileSync(new URL("../lib/ben-language.ts", import.meta.url), "utf8");
  const cardSource = readFileSync(new URL("../app/player-odds-card.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(languageSource, /playerOddsFootnote/);
  assert.doesNotMatch(languageSource, /playerOddsKicker/);
  assert.doesNotMatch(languageSource, /Aggregated decimal odds/);
  assert.doesNotMatch(languageSource, /Cuotas decimales promedio/);
  assert.doesNotMatch(languageSource, /Cuotas especiales/);
  assert.doesNotMatch(languageSource, /Next-Match Player Odds/);
  assert.doesNotMatch(languageSource, /Cuotas de Ben en el próximo partido/);
  assert.doesNotMatch(cardSource, /playerOddsKicker/);
  assert.match(cardSource, /playerOddsSubtitle/);
});
