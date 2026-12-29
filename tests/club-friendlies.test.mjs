import test from "node:test";
import assert from "node:assert/strict";
import {
  isClubFriendlyMatch,
  matchesListPath
} from "../lib/club-friendlies.ts";
import { recordsFromSnapshot } from "../lib/match-record.ts";

function publicMatches(snapshot) {
  return recordsFromSnapshot(snapshot).filter((record) => !isClubFriendlyMatch(record));
}

test("excludes Sheffield United preseason friendlies and keeps cups and Chile internationals", () => {
  assert.equal(isClubFriendlyMatch({
    id: 219351,
    home: "Rotherham United",
    away: "Sheffield United",
    competition: "",
    trackedTeam: "Sheffield United"
  }), true);

  assert.equal(isClubFriendlyMatch({
    id: 9001,
    home: "Sheffield United",
    away: "Bochum",
    competition: "Club Friendlies",
    trackedTeam: "Sheffield United"
  }), true);

  assert.equal(isClubFriendlyMatch({
    id: 212746,
    home: "Mansfield Town",
    away: "Sheffield United",
    competition: "EFL Cup",
    trackedTeam: "Sheffield United"
  }), false);

  assert.equal(isClubFriendlyMatch({
    id: 214246,
    home: "Sheffield United",
    away: "Middlesbrough",
    competition: "Championship",
    trackedTeam: "Sheffield United"
  }), false);

  assert.equal(isClubFriendlyMatch({
    id: 605985,
    home: "Mexico",
    away: "Chile",
    competition: "Friendlies",
    trackedTeam: "Chile",
    tracked_team_type: "national"
  }), false);
});

test("hides club friendlies from the public match catalog", () => {
  const records = publicMatches({
    player_id: 6230,
    player_status: {
      completed_matches: [
        {
          id: 219351,
          slug: "2026-07-25-rotherham-united-vs-sheffield-united-219351",
          kickoff: "2026-07-25T14:00:00Z",
          home: "Rotherham United",
          away: "Sheffield United",
          competition: "Club Friendlies",
          trackedTeam: "Sheffield United",
          appearanceSummary: "Status unknown",
          statusType: "unknown"
        },
        {
          id: 214246,
          slug: "2026-12-26-sheffield-united-vs-middlesbrough-214246",
          kickoff: "2026-12-26T12:30:00Z",
          home: "Sheffield United",
          away: "Middlesbrough",
          competition: "Championship",
          trackedTeam: "Sheffield United",
          appearanceSummary: "Started",
          statusType: "started",
          played: true
        },
        {
          id: 605985,
          slug: "2026-10-07-mexico-vs-chile-605985",
          kickoff: "2026-10-07T00:00:00Z",
          home: "Mexico",
          away: "Chile",
          competition: "Friendlies",
          trackedTeam: "Chile",
          appearanceSummary: "Came off the bench",
          statusType: "substitute",
          played: true
        }
      ]
    }
  });

  assert.deepEqual(records.map((record) => record.id), [214246, 605985]);
  assert.equal(matchesListPath("en-uk"), "/en-uk/matches");
  assert.equal(matchesListPath("es-cl"), "/matches");
});
