import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregateBenPlayerOdds,
  aggregateDecimalOdds,
  americanOddsToDecimal,
  findNextSheffieldUnitedEvent,
  isBenBreretonName,
  preserveRecentPlayerOdds,
  resolvePlayerOddsForRefresh,
  oddsRefreshIntervalMs,
  nextClubOddsFixture
} from "../lib/propline.ts";
import { readFileSync } from "node:fs";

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

const clubFixture = {
  tracked_team_type: "club",
  league_id: 39,
  date: "2027-01-09T15:00:00Z",
  home: { name: "Sheffield United" },
  away: { name: "Lincoln City" }
};

const storedOdds = {
  event_id: "1049043",
  sport_key: "soccer_fa_cup",
  match: "Sheffield United vs Lincoln City",
  commence_time: "2027-01-09T15:00:00Z",
  updated_at: "2027-01-02T01:28:07.084Z",
  markets: {
    first_goalscorer: { price: 6.5, bookmaker_count: 4 },
    anytime_goalscorer: { price: null, bookmaker_count: 0 },
    to_be_booked: { price: null, bookmaker_count: 0 },
    player_to_assist: { price: 4.21, bookmaker_count: 5 }
  }
};

function oddsResponse(status, body, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

test("odds schedule windows are 12h, 6h and hourly", () => {
  const now = Date.parse("2027-01-02T00:00:00Z");
  assert.equal(oddsRefreshIntervalMs(now + 49 * 60 * 60 * 1000, now), 12 * 60 * 60 * 1000);
  assert.equal(oddsRefreshIntervalMs(now + 24 * 60 * 60 * 1000, now), 6 * 60 * 60 * 1000);
  assert.equal(oddsRefreshIntervalMs(now + 2 * 60 * 60 * 1000, now), 60 * 60 * 1000);
});

test("deploy refresh skips PropLine while the odds window is still open", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    calls.push(String(input));
    return oddsResponse(500, {});
  };
  try {
    const result = await resolvePlayerOddsForRefresh(storedOdds, {
      apiKey: "test-key",
      now: Date.parse("2027-01-02T06:00:00Z"),
      fixtureListLoaded: true,
      clubFixtures: [clubFixture],
      existingRefresh: {
        last_attempt_at: "2027-01-02T01:00:00Z",
        daily_remaining: 800,
        fixture: { commence_time: clubFixture.date, home: "Sheffield United", away: "Lincoln City" }
      }
    });
    assert.equal(calls.length, 0);
    assert.equal(result.odds.updated_at, storedOdds.updated_at);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("matching stored odds use one direct event odds call", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    calls.push(String(input));
    return oddsResponse(200, {
      id: "1049043",
      sport_key: "soccer_fa_cup",
      home_team: "Sheffield United",
      away_team: "Lincoln City",
      commence_time: "2027-01-09T15:00:00Z",
      bookmakers: []
    }, { "x-daily-used": "12", "x-daily-remaining": "988" });
  };
  try {
    const result = await resolvePlayerOddsForRefresh(storedOdds, {
      apiKey: "test-key",
      now: Date.parse("2027-01-02T14:00:00Z"),
      fixtureListLoaded: true,
      clubFixtures: [clubFixture],
      existingRefresh: { last_attempt_at: "2027-01-02T01:00:00Z", daily_remaining: 900 }
    });
    assert.equal(calls.length, 1);
    assert.match(calls[0], /\/sports\/soccer_fa_cup\/events\/1049043\/odds/);
    assert.equal(result.refresh.daily_remaining, 988);
    assert.equal(result.odds.markets.first_goalscorer.price, 6.5);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a changed fixture discovers the matching event before requesting odds", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("/events/new-event/odds")) {
      return oddsResponse(200, {
        id: "new-event",
        sport_key: "soccer_championship",
        home_team: "Burnley",
        away_team: "Sheffield United",
        commence_time: "2027-01-16T15:00:00Z",
        bookmakers: []
      });
    }
    return oddsResponse(200, [{
      id: "new-event",
      sport_key: "soccer_championship",
      home_team: "Burnley",
      away_team: "Sheffield United",
      commence_time: "2027-01-16T15:00:00Z"
    }]);
  };
  try {
    const result = await resolvePlayerOddsForRefresh(storedOdds, {
      apiKey: "test-key",
      now: Date.parse("2027-01-10T12:00:00Z"),
      fixtureListLoaded: true,
      clubFixtures: [{
        tracked_team_type: "club",
        league_id: 12,
        date: "2027-01-16T15:00:00Z",
        home: { name: "Burnley" },
        away: { name: "Sheffield United" }
      }],
      existingRefresh: { last_attempt_at: "2027-01-09T16:00:00Z", daily_remaining: 900 }
    });
    assert.equal(calls.length, 2);
    assert.match(calls[0], /\/sports\/soccer_championship\/events$/);
    assert.match(calls[1], /\/events\/new-event\/odds/);
    assert.equal(result.odds.event_id, "new-event");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a 429 backs off and keeps the stored odds timestamp", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => oddsResponse(429, { error: "rate limited" }, { "retry-after": "120", "x-daily-remaining": "40" });
  try {
    const now = Date.parse("2027-01-02T14:00:00Z");
    const result = await resolvePlayerOddsForRefresh(storedOdds, {
      apiKey: "test-key",
      now,
      fixtureListLoaded: true,
      clubFixtures: [clubFixture],
      existingRefresh: { last_attempt_at: "2027-01-02T01:00:00Z", daily_remaining: 900 }
    });
    assert.equal(result.odds.updated_at, storedOdds.updated_at);
    assert.equal(result.refresh.last_status, 429);
    assert.equal(result.refresh.backoff_until, new Date(now + 120_000).toISOString());
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a quota block ends at the stored daily reset and missing headers stay unknown", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    calls.push(String(input));
    return oddsResponse(200, {
      id: "1049043",
      sport_key: "soccer_fa_cup",
      home_team: "Sheffield United",
      away_team: "Lincoln City",
      commence_time: "2027-01-09T15:00:00Z",
      bookmakers: []
    });
  };
  try {
    const blocked = await resolvePlayerOddsForRefresh(storedOdds, {
      apiKey: "test-key",
      now: Date.parse("2027-01-02T23:30:00Z"),
      fixtureListLoaded: true,
      clubFixtures: [clubFixture],
      existingRefresh: {
        last_attempt_at: "2027-01-02T22:00:00Z",
        last_status: 429,
        daily_remaining: 0,
        daily_reset: "2027-01-03T00:00:00Z",
        backoff_until: "2027-01-03T00:00:00Z",
        fixture: { commence_time: clubFixture.date, home: "Sheffield United", away: "Lincoln City" }
      }
    });
    assert.equal(calls.length, 0);
    assert.equal(blocked.refresh.daily_remaining, 0);

    const afterReset = await resolvePlayerOddsForRefresh(storedOdds, {
      apiKey: "test-key",
      now: Date.parse("2027-01-03T00:00:00Z"),
      fixtureListLoaded: true,
      clubFixtures: [clubFixture],
      existingRefresh: {
        last_attempt_at: "2027-01-02T10:00:00Z",
        last_status: 429,
        daily_remaining: 0,
        daily_reset: "2027-01-03T00:00:00Z",
        backoff_until: "2027-01-04T00:00:00Z",
        fixture: { commence_time: clubFixture.date, home: "Sheffield United", away: "Lincoln City" }
      }
    });
    assert.equal(calls.length, 1);

    const unknownQuota = await resolvePlayerOddsForRefresh(storedOdds, {
      apiKey: "test-key",
      now: Date.parse("2027-01-02T14:00:00Z"),
      fixtureListLoaded: true,
      clubFixtures: [clubFixture],
      existingRefresh: {
        last_attempt_at: "2027-01-02T01:00:00Z",
        daily_remaining: null,
        fixture: { commence_time: clubFixture.date, home: "Sheffield United", away: "Lincoln City" }
      }
    });
    assert.equal(calls.length, 2);
    assert.equal(unknownQuota.refresh.last_status, 200);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a new next fixture requests odds without waiting for the old interval", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("/odds")) {
      return oddsResponse(200, {
        id: "new-event",
        sport_key: "soccer_championship",
        home_team: "Burnley",
        away_team: "Sheffield United",
        commence_time: "2027-01-16T15:00:00Z",
        bookmakers: []
      });
    }
    return oddsResponse(200, [{
      id: "new-event",
      home_team: "Burnley",
      away_team: "Sheffield United",
      commence_time: "2027-01-16T15:00:00Z"
    }]);
  };
  try {
    const result = await resolvePlayerOddsForRefresh(storedOdds, {
      apiKey: "test-key",
      now: Date.parse("2027-01-02T02:00:00Z"),
      fixtureListLoaded: true,
      clubFixtures: [{
        tracked_team_type: "club",
        league_id: 12,
        date: "2027-01-16T15:00:00Z",
        home: { name: "Burnley" },
        away: { name: "Sheffield United" }
      }],
      existingRefresh: {
        last_attempt_at: "2027-01-02T01:30:00Z",
        daily_remaining: 900,
        fixture: { commence_time: clubFixture.date, home: "Sheffield United", away: "Lincoln City" }
      }
    });
    assert.equal(calls.length, 2);
    assert.equal(result.odds.event_id, "new-event");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("the five-minute scheduler refreshes odds without a full refresh", () => {
  const jobs = readFileSync(new URL("../lib/football-jobs.ts", import.meta.url), "utf8");
  assert.match(jobs, /async function refreshOddsOnly/);
  assert.match(jobs, /resolvePlayerOddsForRefresh/);
  assert.match(jobs, /refreshOddsOnly\(await readPage\(\)\)/);
  const oddsOnly = jobs.slice(jobs.indexOf("async function refreshOddsOnly"), jobs.indexOf("async function readPage"));
  assert.match(oddsOnly, /resolvePlayerOddsForRefresh/);
  assert.match(oddsOnly, /sameField/);
  assert.match(oddsOnly, /if \(oddsChanged\) await refreshView/);
  assert.doesNotMatch(oddsOnly, /refreshPlayerPage/);
});

test("no future club fixture is recorded and does not call PropLine again for 12 hours", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    calls.push(String(input));
    return oddsResponse(200, []);
  };
  try {
    const first = await resolvePlayerOddsForRefresh(storedOdds, {
      apiKey: "test-key",
      now: Date.parse("2027-01-02T12:00:00Z"),
      fixtureListLoaded: false,
      storedFixtures: []
    });
    assert.equal(calls.length, 0);
    assert.equal(first.refresh.last_error, "no_fixture");
    assert.equal(first.refresh.fixture, null);

    const second = await resolvePlayerOddsForRefresh(storedOdds, {
      apiKey: "test-key",
      now: Date.parse("2027-01-02T12:05:00Z"),
      fixtureListLoaded: false,
      storedFixtures: [],
      existingRefresh: first.refresh
    });
    assert.equal(calls.length, 0);
    assert.equal(second.refresh.last_attempt_at, first.refresh.last_attempt_at);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("kick-off drift of a few hours does not refetch the same PropLine event", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    calls.push(String(input));
    return oddsResponse(500, {});
  };
  try {
    const result = await resolvePlayerOddsForRefresh(storedOdds, {
      apiKey: "test-key",
      now: Date.parse("2027-01-02T02:00:00Z"),
      fixtureListLoaded: true,
      clubFixtures: [{ ...clubFixture, date: "2027-01-09T15:02:00Z" }],
      existingRefresh: {
        last_attempt_at: "2027-01-02T01:30:00Z",
        daily_remaining: 900,
        fixture: {
          event_id: "1049043",
          sport_key: "soccer_fa_cup",
          commence_time: "2027-01-09T15:00:00Z",
          home: "Sheffield United",
          away: "Lincoln City"
        }
      }
    });
    assert.equal(calls.length, 0);
    assert.equal(result.odds.event_id, "1049043");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("odds fixture selection skips kick-off, live and finished matches", () => {
  const now = Date.parse("2027-01-09T15:00:00Z");
  assert.equal(nextClubOddsFixture([{ ...clubFixture, date: "2027-01-09T15:00:00Z" }], now), null);
  assert.equal(nextClubOddsFixture([{ ...clubFixture, date: "2027-01-09T16:00:00Z", status: "live" }], now), null);
  assert.equal(nextClubOddsFixture([{ ...clubFixture, date: "2027-01-09T16:00:00Z", status: "finished" }], now), null);
  assert.equal(nextClubOddsFixture([{ ...clubFixture, date: "2027-01-09T16:00:00Z", status: "notstarted" }], now)?.date, "2027-01-09T16:00:00Z");
});

test("a fixture change still waits for an active PropLine backoff", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    calls.push(String(input));
    return oddsResponse(200, []);
  };
  try {
    const result = await resolvePlayerOddsForRefresh(storedOdds, {
      apiKey: "test-key",
      now: Date.parse("2027-01-02T02:00:00Z"),
      fixtureListLoaded: true,
      clubFixtures: [{
        tracked_team_type: "club",
        league_id: 12,
        date: "2027-01-16T15:00:00Z",
        home: { name: "Burnley" },
        away: { name: "Sheffield United" }
      }],
      existingRefresh: {
        last_attempt_at: "2027-01-02T01:50:00Z",
        last_status: 503,
        backoff_until: "2027-01-02T03:00:00Z",
        fixture: { commence_time: clubFixture.date, home: "Sheffield United", away: "Lincoln City" }
      }
    });
    assert.equal(calls.length, 0);
    assert.equal(result.refresh.backoff_until, "2027-01-02T03:00:00Z");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("refresh asks for odds only after the upcoming club fixtures are merged", () => {
  const refresh = readFileSync(new URL("../lib/refresh.ts", import.meta.url), "utf8");
  const oddsAt = refresh.indexOf("await resolvePlayerOddsForRefresh");
  const mergedAt = refresh.indexOf("const mergedUpcoming");
  assert.ok(mergedAt > 0 && oddsAt > mergedAt);
  assert.equal(refresh.includes("playerOddsPromise"), false);
});
