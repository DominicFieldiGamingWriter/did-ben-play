import test from "node:test";
import assert from "node:assert/strict";
import { extractConfirmedStartingXI } from "../lib/confirmed-starting-xi.ts";

const starters = [
  ["Cooper", 1],
  ["Tanganga", 2],
  ["Ben Brereton Díaz", 6230],
  ["Player Four", 4],
  ["Player Five", 5],
  ["Player Six", 6],
  ["Player Seven", 7],
  ["Player Eight", 8],
  ["Player Nine", 9],
  ["Player Ten", 10],
  ["Player Eleven", 11]
].map(([name, id]) => ({ player: { id, name } }));

const otherStartingXI = [
  ...starters.filter(entry => entry.player.id !== 6230),
  { player: { id: 13, name: "Player Twelve" } }
];

function makeLineup({
  status = "confirmed",
  beta = status !== "confirmed",
  updatedAt = "2026-12-18T19:00:00Z",
  homeId = 219,
  awayId = 8,
  homePlayers = starters,
  homeSubs = [{ player: { id: 12, name: "Substitute One" } }],
  awayPlayers = starters.map((item, index) => ({
    player: { id: 100 + index, name: `Away Player ${index + 1}` }
  })),
  awaySubs = [{ player: { id: 112, name: "Away Substitute" } }]
} = {}) {
  return {
    status,
    lineups: [{
      lineup_status: status,
      beta,
      updated_at: updatedAt,
      lineups: {
        home: {
          team: { id: homeId, name: "Sheffield United" },
          players: homePlayers,
          substitutes: homeSubs
        },
        away: {
          team: { id: awayId, name: "West Ham United" },
          players: awayPlayers,
          substitutes: awaySubs
        }
      }
    }]
  };
}

const fixture = {
  id: 214198,
  tracked_team_id: 219,
  tracked_team_name: "Sheffield United",
  home_team_id: 219,
  away_team_id: 8,
  home: { id: 219, name: "Sheffield United" },
  away: { id: 8, name: "West Ham United" },
  date: "2026-12-18T20:00:00Z"
};

test("extracts the confirmed XI from the tracked home side and preserves provider order", () => {
  const result = extractConfirmedStartingXI(makeLineup(), fixture, 6230, "Ben Brereton Díaz");
  assert.ok(result);
  assert.deepEqual(result.startingXI.map(player => player.name), [
    "Cooper", "Tanganga", "Ben Brereton Díaz", "Player Four", "Player Five",
    "Player Six", "Player Seven", "Player Eight", "Player Nine", "Player Ten", "Player Eleven"
  ]);
  assert.equal(result.playerRole, "starting");
});

test("selects the tracked away side rather than accidentally showing the home XI", () => {
  const awayFixture = {
    ...fixture,
    tracked_team_id: 8,
    tracked_team_name: "West Ham United"
  };
  const result = extractConfirmedStartingXI(makeLineup(), awayFixture, 6230, "Ben Brereton Díaz");
  assert.ok(result);
  assert.equal(result.startingXI[0].name, "Away Player 1");
  assert.equal(result.playerRole, "not_in_squad");
});

test("reports the tracked player as a substitute when he is on the confirmed bench", () => {
  const result = extractConfirmedStartingXI(
    makeLineup({
      homePlayers: otherStartingXI,
      homeSubs: [{ player: { id: 6230, name: "Ben Brereton Díaz" } }]
    }),
    fixture,
    6230,
    "Ben Brereton Díaz"
  );
  assert.ok(result);
  assert.equal(result.playerRole, "substitute");
});

test("reports the tracked player absent from a confirmed XI and bench", () => {
  const result = extractConfirmedStartingXI(
    makeLineup({
      homePlayers: otherStartingXI,
      homeSubs: [{ player: { id: 12, name: "Another Substitute" } }]
    }),
    fixture,
    6230,
    "Ben Brereton Díaz"
  );
  assert.ok(result);
  assert.equal(result.playerRole, "not_in_squad");
});

test("does not display predicted lineups as confirmed starting XIs", () => {
  assert.equal(
    extractConfirmedStartingXI(makeLineup({ status: "predicted" }), fixture, 6230, "Ben Brereton Díaz"),
    null
  );
});

test("rejects a BSD response marked confirmed when the substitutes lists are empty", () => {
  assert.equal(
    extractConfirmedStartingXI(makeLineup({ homeSubs: [], awaySubs: [] }), fixture, 6230, "Ben Brereton Díaz"),
    null
  );
});

test("rejects a confirmed flag when BSD marks the response as beta/predicted", () => {
  assert.equal(
    extractConfirmedStartingXI(makeLineup({ beta: true }), fixture, 6230, "Ben Brereton Díaz"),
    null
  );
});

test("accepts a complete provider-confirmed XI updated just over two hours before kickoff", () => {
  const result = extractConfirmedStartingXI(
    makeLineup({ updatedAt: "2026-12-18T17:59:00Z" }),
    fixture,
    6230,
    "Ben Brereton Díaz"
  );
  assert.ok(result);
});

test("rejects a confirmed lineup response older than six hours before kickoff", () => {
  assert.equal(
    extractConfirmedStartingXI(
      makeLineup({ updatedAt: "2026-12-18T13:59:00Z" }),
      fixture,
      6230,
      "Ben Brereton Díaz"
    ),
    null
  );
});

test("does not display unavailable lineups", () => {
  assert.equal(
    extractConfirmedStartingXI({
      status: "unavailable",
      lineups: [{ lineup_status: "unavailable", lineups: null }]
    }, fixture, 6230, "Ben Brereton Díaz"),
    null
  );
});

test("does not display an incomplete or unnamed XI", () => {
  assert.equal(
    extractConfirmedStartingXI(
      makeLineup({ homePlayers: starters.slice(0, 10) }),
      fixture,
      6230,
      "Ben Brereton Díaz"
    ),
    null
  );
  assert.equal(
    extractConfirmedStartingXI(
      makeLineup({ homePlayers: [...starters.slice(0, 10), { player: { id: 11 } }] }),
      fixture,
      6230,
      "Ben Brereton Díaz"
    ),
    null
  );
});

test("does not guess which team is tracked when side identity cannot be verified", () => {
  const noIdsFixture = {
    ...fixture,
    tracked_team_id: 999,
    home_team_id: null,
    away_team_id: null,
    home: null,
    away: null
  };
  const noTeamIdLineup = makeLineup();
  delete noTeamIdLineup.lineups[0].lineups.home.team;
  delete noTeamIdLineup.lineups[0].lineups.away.team;
  assert.equal(
    extractConfirmedStartingXI(noTeamIdLineup, noIdsFixture, 6230, "Ben Brereton Díaz"),
    null
  );
});

const officialSheffieldUnitedFixture = {
  id: 214236,
  tracked_team_id: 219,
  tracked_team_name: "Sheffield United",
  home_team_id: 217,
  away_team_id: 219,
  home: { id: 217, name: "West Bromwich Albion" },
  away: { id: 219, name: "Sheffield United" },
  date: "2026-12-18T20:00:00Z"
};

test("uses Sheffield United's official published team sheet for fixture 214236", () => {
  const result = extractConfirmedStartingXI(
    null,
    officialSheffieldUnitedFixture,
    6230,
    "Ben Brereton Díaz"
  );
  assert.ok(result);
  assert.equal(result.playerRole, "starting");
  assert.equal(result.source, "Sheffield United official Instagram team sheet");
  assert.deepEqual(result.startingXI.map(player => player.name), [
    "Michael Cooper",
    "Japhet Tanganga",
    "Hamza Choudhury",
    "Jordan Ayew",
    "Harrison Burrows",
    "Liam Kitching",
    "Ben Brereton Díaz",
    "Kalvin Phillips",
    "Rhys Norrington-Davies",
    "Sydie Peck",
    "Jaïro Riedewald"
  ]);
  assert.equal(result.substitutes.length, 9);
});

test("does not apply the Sheffield United manual team sheet to another fixture or team", () => {
  assert.equal(
    extractConfirmedStartingXI(null, { ...officialSheffieldUnitedFixture, id: 214237 }, 6230, "Ben Brereton Díaz"),
    null
  );
  assert.equal(
    extractConfirmedStartingXI(
      null,
      { ...officialSheffieldUnitedFixture, tracked_team_id: 217, tracked_team_name: "West Bromwich Albion" },
      6230,
      "Ben Brereton Díaz"
    ),
    null
  );
});
