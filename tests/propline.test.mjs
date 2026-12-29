import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregateBenPlayerOdds,
  aggregateDecimalOdds,
  americanOddsToDecimal,
  findNextSheffieldUnitedEvent,
  isBenBreretonName,
  preserveRecentPlayerOdds
} from "../lib/propline.ts";

test("converts American odds to decimal using the PropLine price rules", () => {
  assert.equal(americanOddsToDecimal(300), 4);
  assert.equal(americanOddsToDecimal(-165), 1 + 100 / 165);
  assert.equal(americanOddsToDecimal(100), 2);
  assert.equal(americanOddsToDecimal(-100), 2);
  assert.equal(americanOddsToDecimal(4), 4);
  assert.equal(americanOddsToDecimal(0), null);
  assert.equal(americanOddsToDecimal("not-a-price"), null);
});

test("matches Ben Brereton across PropLine name variants", () => {
  assert.equal(isBenBreretonName("Ben Brereton"), true);
  assert.equal(isBenBreretonName("Ben Brereton Diaz (SHU)"), true);
  assert.equal(isBenBreretonName("Ben Brereton Díaz"), true);
  assert.equal(isBenBreretonName("brereton"), true);
  assert.equal(isBenBreretonName("Oliver McBurnie"), false);
  assert.equal(isBenBreretonName(""), false);
});

test("aggregates Ben player-prop prices across bookmakers as average decimal odds", () => {
  const payload = {
    data: {
      id: "evt-1",
      sport_key: "soccer_championship",
      home_team: "Burnley",
      away_team: "Sheffield United",
      commence_time: "2027-01-01T17:30:00Z",
      bookmakers: [
        {
          key: "draftkings",
          title: "DraftKings",
          markets: [
            {
              key: "first_goal_scorer",
              outcomes: [
                { name: "Ben Brereton", description: "Ben Brereton", price: 300 },
                { name: "Oliver McBurnie", description: "Oliver McBurnie", price: 250 }
              ]
            },
            {
              key: "anytime_goal_scorer",
              outcomes: [
                { name: "Yes", description: "Ben Brereton Diaz (SHU)", price: 150 }
              ]
            },
            {
              key: "player_cards",
              outcomes: [
                { name: "Yes", description: "Ben Brereton Díaz", price: 200 },
                { name: "No", description: "Ben Brereton Díaz", price: -250 }
              ]
            },
            {
              key: "player_assists",
              outcomes: [
                { name: "Over", description: "Ben Brereton", price: 180, point: 0.5 },
                { name: "Under", description: "Ben Brereton", price: -220, point: 0.5 }
              ]
            }
          ]
        },
        {
          key: "fanduel",
          title: "FanDuel",
          markets: [
            {
              key: "first_goal_scorer",
              outcomes: [
                { name: "Ben Brereton Diaz (SHU)", price: 280 }
              ]
            },
            {
              key: "anytime_goal_scorer",
              outcomes: [
                { name: "Ben Brereton Díaz", description: "Ben Brereton Díaz", price: 140 }
              ]
            },
            {
              key: "player_cards",
              outcomes: [
                { name: "Ben Brereton", description: "Ben Brereton", price: 190 }
              ]
            },
            {
              key: "player_assists",
              outcomes: [
                { name: "1+ Assists", description: "Ben Brereton Diaz (SHU)", price: 170 }
              ]
            }
          ]
        }
      ]
    }
  };

  const markets = aggregateBenPlayerOdds(payload);

  assert.deepEqual(markets.first_goalscorer, {
    price: 3.9,
    bookmaker_count: 2
  });
  assert.deepEqual(markets.anytime_goalscorer, {
    price: 2.45,
    bookmaker_count: 2
  });
  assert.deepEqual(markets.to_be_booked, {
    price: 2.95,
    bookmaker_count: 2
  });
  assert.deepEqual(markets.player_to_assist, {
    price: 2.75,
    bookmaker_count: 2
  });
  assert.equal(JSON.stringify(markets).includes("DraftKings"), false);
  assert.equal(JSON.stringify(markets).includes("FanDuel"), false);
});

test("averages decimal odds and rounds to 2 decimal places", () => {
  assert.deepEqual(aggregateDecimalOdds([4, 3.8]), { price: 3.9, bookmaker_count: 2 });
  assert.deepEqual(aggregateDecimalOdds([]), { price: null, bookmaker_count: 0 });
});

test("finds the next upcoming Sheffield United event", () => {
  const event = findNextSheffieldUnitedEvent([
    {
      id: "later",
      home_team: "Sheffield United",
      away_team: "Leeds United",
      commence_time: "2027-01-10T15:00:00Z"
    },
    {
      id: "next",
      home_team: "Burnley",
      away_team: "Sheffield United",
      commence_time: "2027-01-01T17:30:00Z"
    },
    {
      id: "other",
      home_team: "Sunderland",
      away_team: "Norwich City",
      commence_time: "2026-12-30T15:00:00Z"
    }
  ], "soccer_championship", Date.parse("2026-12-29T22:00:00Z"));

  assert.equal(event?.id, "next");
});

test("keeps recent player odds for the same fixture when PropLine returns no markets", () => {
  const existing = {
    event_id: "evt-1",
    sport_key: "soccer_championship",
    match: "Burnley vs Sheffield United",
    commence_time: "2027-01-01T17:30:00Z",
    updated_at: "2026-12-29T10:00:00Z",
    markets: {
      first_goalscorer: { price: 3.9, bookmaker_count: 2 },
      anytime_goalscorer: { price: 2.45, bookmaker_count: 2 },
      to_be_booked: { price: 2.95, bookmaker_count: 2 },
      player_to_assist: { price: 2.75, bookmaker_count: 2 }
    }
  };

  const incoming = {
    ...existing,
    updated_at: "2026-12-29T12:00:00Z",
    markets: {
      first_goalscorer: { price: null, bookmaker_count: 0 },
      anytime_goalscorer: { price: null, bookmaker_count: 0 },
      to_be_booked: { price: null, bookmaker_count: 0 },
      player_to_assist: { price: null, bookmaker_count: 0 }
    }
  };

  assert.deepEqual(preserveRecentPlayerOdds(existing, incoming), existing);
  assert.deepEqual(preserveRecentPlayerOdds(existing, null), existing);
});
