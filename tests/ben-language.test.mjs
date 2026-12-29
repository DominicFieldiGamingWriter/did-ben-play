import test from "node:test";
import assert from "node:assert/strict";
import { getBenTranslation } from "../lib/ben-language.ts";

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
