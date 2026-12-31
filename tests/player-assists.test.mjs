import test from "node:test";
import assert from "node:assert/strict";
import {
  extractMatchRecord,
  incidentAssistMatchesPlayer,
  playerNamesMatch,
  summariseSeason
} from "../lib/match-record.ts";
import { classifyAppearance } from "../lib/match-archive-logic.ts";

const BEN_ID = 6230;
const BEN_NAME = "Ben Brereton Díaz";

test("matches Ben by id, full name, accents, and shortened feed names", () => {
  assert.equal(playerNamesMatch("Ben Brereton Díaz", BEN_NAME), true);
  assert.equal(playerNamesMatch("ben brereton diaz", BEN_NAME), true);
  assert.equal(playerNamesMatch("B. Brereton Díaz", BEN_NAME), true);
  assert.equal(playerNamesMatch("B. Brereton", BEN_NAME), true);
  assert.equal(playerNamesMatch("Brereton Díaz", BEN_NAME), true);
  assert.equal(playerNamesMatch("Brereton Diaz", BEN_NAME), true);
  assert.equal(playerNamesMatch("T. Campbell", BEN_NAME), false);
  assert.equal(playerNamesMatch("Díaz", BEN_NAME), false);
  assert.equal(playerNamesMatch("Brereton", BEN_NAME), false);
});

test("counts an assist when the id matches, or when the id is missing and the name matches", () => {
  assert.equal(incidentAssistMatchesPlayer({ assist_id: BEN_ID }, BEN_ID, BEN_NAME), true);
  assert.equal(incidentAssistMatchesPlayer({ assist_id: null, assist_name: "B. Brereton Díaz" }, BEN_ID, BEN_NAME), true);
  assert.equal(incidentAssistMatchesPlayer({ assist: { name: "Brereton Díaz" } }, BEN_ID, BEN_NAME), true);
  assert.equal(incidentAssistMatchesPlayer({ assist_id: 12, assist_name: "B. Brereton Díaz" }, BEN_ID, BEN_NAME), false);
  assert.equal(incidentAssistMatchesPlayer({ assist_id: null, assist_name: "S. Peck" }, BEN_ID, BEN_NAME), false);
});

test("extracts season assists from name-only feed incidents", () => {
  const lincoln = extractMatchRecord({
    id: 214076,
    date: "2026-10-10T14:00:00Z",
    home: { name: "Sheffield United" },
    away: { name: "Lincoln City" },
    home_score: 3,
    away_score: 0,
    tracked_team_name: "Sheffield United",
    incidents: [
      { type: "goal", player_id: 45, player_name: "P. Bamford", assist_id: null, assist_name: "B. Brereton Díaz" }
    ],
    player_status: {
      played: true,
      type: "started",
      appearance: { started: true, minutes: 84, summary: "Started · 84 mins" }
    }
  }, null, BEN_ID, BEN_NAME);

  const preston = extractMatchRecord({
    id: 214134,
    date: "2026-11-03T19:45:00Z",
    home: { name: "Preston North End" },
    away: { name: "Sheffield United" },
    home_score: 2,
    away_score: 3,
    tracked_team_name: "Sheffield United",
    incidents: [
      { type: "goal", player_id: 42, player_name: "S. Peck", assist_name: "Brereton Díaz" }
    ],
    player_status: {
      played: true,
      type: "started",
      appearance: { started: true, minutes: 90, summary: "Started · 90 mins" }
    }
  }, null, BEN_ID, BEN_NAME);

  const westHam = extractMatchRecord({
    id: 214198,
    date: "2026-12-04T20:00:00Z",
    home: { name: "Sheffield United" },
    away: { name: "West Ham United" },
    home_score: 1,
    away_score: 1,
    tracked_team_name: "Sheffield United",
    incidents: [
      { type: "goal", player_id: 45, player_name: "P. Bamford", assist_id: BEN_ID, assist_name: "B. Brereton" }
    ],
    player_status: {
      played: true,
      type: "started",
      appearance: { started: true, minutes: 88, summary: "Started · 88 mins" }
    }
  }, null, BEN_ID, BEN_NAME);

  const derby = extractMatchRecord({
    id: 214253,
    date: "2026-12-29T19:45:00Z",
    home: { name: "Derby County" },
    away: { name: "Sheffield United" },
    home_score: 2,
    away_score: 2,
    tracked_team_name: "Sheffield United",
    incidents: [
      { type: "goal", player_id: BEN_ID, player_name: "B. Brereton Díaz", assist_id: null, assist_name: "T. Campbell" }
    ],
    player_status: {
      played: true,
      type: "started",
      appearance: { started: true, minutes: 90, summary: "Started · 90 mins" }
    }
  }, null, BEN_ID, BEN_NAME);

  assert.equal(lincoln.assists, 1);
  assert.equal(lincoln.goals, 0);
  assert.equal(preston.assists, 1);
  assert.equal(westHam.assists, 1);
  assert.equal(derby.assists, 0);
  assert.equal(derby.goals, 1);
  assert.deepEqual(summariseSeason([lincoln, preston, westHam, derby]), {
    matches: 4,
    played: 4,
    started: 4,
    minutes: 352,
    goals: 1,
    assists: 3,
    yellowCards: 0,
    redCards: 0
  });
});

test("treats a name-only assist as proof that Ben appeared", () => {
  const appearance = classifyAppearance(null, [], [
    { type: "goal", player_id: 45, player_name: "P. Bamford", assist_id: null, assist_name: "B. Brereton", minute: 12 }
  ], BEN_ID, { playerName: BEN_NAME });
  assert.equal(appearance.played, true);
});
