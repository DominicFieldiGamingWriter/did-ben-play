import test from "node:test";
import assert from "node:assert/strict";
import { extractMatchRecord, isIndexableMatch, recordsFromSnapshot } from "../lib/match-record.ts";

test("Troy match pages require confirmed appearance data", () => {
  const record = extractMatchRecord({
    id: 88,
    date: "2026-12-21T20:00:00Z",
    home: { name: "Athletic Club" },
    away: { name: "Real Betis" },
    home_score: 2,
    away_score: 1,
    tracked_team_name: "Real Betis",
    player_status: {
      played: true,
      type: "substitute",
      appearance: { started: false, minutes: 18, summary: "Didn't start. Subbed on. Played 18 mins." }
    }
  }, null, 99);
  assert.equal(isIndexableMatch(record), true);
  assert.equal(record.opponent, "Athletic Club");
  assert.equal(record.minutes, 18);
});

test("Troy snapshot can publish the latest cached match", () => {
  const records = recordsFromSnapshot({
    player_id: 99,
    last_fixture: {
      id: 88,
      date: "2026-12-21T20:00:00Z",
      home_team_name: "Athletic Club",
      away_team_name: "Real Betis",
      player_status: {
        played: true,
        type: "substitute",
        appearance: { started: false, minutes: 18, summary: "Came on as a substitute." }
      }
    }
  });
  assert.equal(records.length, 1);
});
