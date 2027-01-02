import test from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_URL = "https://supabase.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-test";
process.env.BSD_API_KEY = "bsd-test";
process.env.SHARED_LIVE_FIXTURE_SECRET = "shared-test";
process.env.BSD_USAGE_INGEST_SECRET = "usage-test";

const TEAM_ID = 88;
const PLAYER_ID = 6230;
const FIXTURE_ID = 900001;
const PREVIOUS_ID = 900000;

const state = {
  page: null,
  feed: "upcoming",
  kickoff: new Date(Date.now() - 20 * 60 * 1000).toISOString()
};

function fixture(status, minute = null) {
  return {
    id: FIXTURE_ID,
    status,
    current_minute: minute,
    date: state.kickoff,
    kickoff: state.kickoff,
    home_team: { id: TEAM_ID, name: "Sheffield United" },
    away_team: { id: 99, name: "Burnley" },
    home_score: status === "finished" ? 1 : 0,
    away_score: 0,
    league: { name: "Championship" }
  };
}

function previousFixture() {
  const kickoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  return {
    id: PREVIOUS_ID,
    status: "finished",
    date: kickoff,
    kickoff,
    home_team: { id: TEAM_ID, name: "Sheffield United" },
    away_team: { id: 77, name: "Watford" },
    home_score: 2,
    away_score: 1,
    league: { name: "Championship" }
  };
}

function currentFixture() {
  if (state.feed === "upcoming") return fixture("scheduled");
  if (state.feed === "live") return fixture("live", 24);
  return fixture("finished", 90);
}

function resetPage(overrides = {}) {
  state.page = {
    id: 1,
    player_id: PLAYER_ID,
    player_name: "Ben Brereton Díaz",
    team_id: TEAM_ID,
    team_name: "Sheffield United",
    live_fixture: null,
    last_fixture: { ...previousFixture(), player_status: { appearance: { played: true, minutes: 90 } } },
    next_fixtures: [fixture("scheduled")],
    player_status: {
      completed_matches: [],
      excluded_friendly_matches: [],
      live_match: null,
      fixture_lifecycle: null,
      post_match_refresh: null,
      national_team_reference: { id: 5, name: "Chile" }
    },
    updated_at: "2027-01-02T00:00:00.000Z",
    last_full_refresh_at: new Date(Date.now() - 7 * 60 * 60 * 1000).toISOString(),
    last_fixture_discovery_at: new Date().toISOString(),
    ...overrides
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

function applyFilters(row, url) {
  for (const [key, value] of url.searchParams.entries()) {
    if (key === "select" || key === "order" || key === "limit") continue;
    const expected = value.startsWith("eq.") ? value.slice(3) : null;
    if (expected == null) continue;
    if (String(row[key]) !== expected) return false;
  }
  return true;
}

globalThis.fetch = async (input, init = {}) => {
  const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(href);
  const method = String(init.method ?? "GET").toUpperCase();

  if (url.hostname === "supabase.test") {
    const table = url.pathname.split("/").pop();
    if (url.pathname.includes("/rpc/claim_bsd_worker_lock")) return json(true);
    if (table === "bsd_api_circuit_breaker") return json(null);
    if (table === "bsd_worker_locks") return json([]);
    if (table === "facebook_page_posts") return json([]);
    if (table !== "player_page") return json([]);

    if (method === "GET") {
      const row = state.page && applyFilters(state.page, url) ? state.page : null;
      const accept = String(init.headers?.Accept ?? init.headers?.accept ?? "");
      if (accept.includes("object")) return json(row);
      return json(row ? [row] : []);
    }

    if (method === "PATCH") {
      const patch = JSON.parse(String(init.body ?? "{}"));
      if (!state.page || !applyFilters(state.page, url)) {
        const accept = String(init.headers?.Accept ?? init.headers?.accept ?? "");
        return json(accept.includes("object") ? null : []);
      }
      state.page = { ...state.page, ...patch, updated_at: patch.updated_at ?? new Date().toISOString() };
      const accept = String(init.headers?.Accept ?? init.headers?.accept ?? "");
      const saved = { id: 1 };
      return json(accept.includes("object") ? saved : [saved]);
    }
  }

  if (url.hostname === "sports.bzzoiro.com") {
    if (url.pathname.endsWith(`/players/${PLAYER_ID}/`)) {
      return json({ id: PLAYER_ID, name: "Ben Brereton Díaz", team_id: TEAM_ID, current_team: { id: TEAM_ID, name: "Sheffield United" }, national_team_id: 5 });
    }
    if (url.pathname.endsWith(`/teams/${TEAM_ID}/`)) return json({ id: TEAM_ID, name: "Sheffield United", logo: null });
    if (url.pathname.endsWith("/teams/5/")) return json({ id: 5, name: "Chile" });
    if (url.pathname.includes("/squad")) return json([{ id: PLAYER_ID, name: "Ben Brereton Díaz" }]);
    if (url.pathname.endsWith("/events/live/")) {
      return json(state.feed === "live" ? [currentFixture()] : []);
    }
    if (url.pathname.includes("/events/")) {
      const status = url.searchParams.get("status");
      const current = currentFixture();
      if (status === "finished") {
        const rows = [previousFixture()];
        if (state.feed === "finished") rows.unshift(current);
        return json(rows);
      }
      if (state.feed === "upcoming") return json([current]);
      return json([]);
    }
    if (url.pathname.includes("/lineups")) return json({ lineups: [] });
    if (url.pathname.includes("/incidents")) return json([]);
    if (url.pathname.includes("/player-stats") || url.pathname.includes("/stats")) return json([]);
    return json([]);
  }

  if (url.hostname === "www.didhamzaplay.com") {
    if (url.pathname.includes("shared-live-fixtures") && method === "GET") {
      const current = currentFixture();
      const lifecycle = state.feed === "finished" ? "finished" : state.feed === "live" ? "live" : "requested";
      return json({
        ok: true,
        record: {
          fixture_id: FIXTURE_ID,
          kickoff_at: state.kickoff,
          lifecycle_state: lifecycle,
          provider_status: current.status,
          snapshot: current,
          checked_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          last_error: null
        }
      });
    }
    return json({ ok: true });
  }

  if (url.hostname === "api.prop-line.com") return json({ data: [] });
  return json([]);
};

const { refreshPlayerPage } = await import("../lib/refresh.ts");
const { runFootballScheduler } = await import("../lib/football-jobs.ts");

async function runOrder(order, feed, kickoff) {
  state.feed = feed === "kickoff" ? "live" : feed;
  state.kickoff = kickoff;
  resetPage({
    next_fixtures: [fixture(feed === "kickoff" || feed === "upcoming" ? "scheduled" : feed === "live" ? "live" : "finished")],
    live_fixture: feed === "kickoff" || feed === "upcoming" ? null : fixture(feed === "live" ? "live" : "finished", feed === "live" ? 12 : 90),
    player_status: {
      completed_matches: [],
      excluded_friendly_matches: [],
      live_match: null,
      fixture_lifecycle: feed === "kickoff" || feed === "upcoming" ? null : { fixture_id: FIXTURE_ID, state: feed === "live" ? "live" : "finished" },
      post_match_refresh: feed === "kickoff" || feed === "upcoming" ? null : { active: true, completed: false, fixture_id: FIXTURE_ID, kickoff_at: kickoff },
      national_team_reference: { id: 5, name: "Chile" }
    }
  });
  if (feed === "upcoming") {
    state.page.next_fixtures = [fixture("scheduled")];
    state.page.live_fixture = null;
  }
  for (const step of order) {
    if (step === "refresh") await refreshPlayerPage();
    else await runFootballScheduler();
  }
  return state.page;
}

const liveKickoff = () => new Date(Date.now() - 20 * 60 * 1000).toISOString();
const finishedKickoff = () => new Date(Date.now() - 30 * 60 * 1000).toISOString();
const clearedKickoff = () => new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();

for (const order of [["refresh", "scheduler"], ["scheduler", "refresh"]]) {
  test(`kick-off keeps a live fixture when ${order.join(" then ")}`, async () => {
    const page = await runOrder(order, "kickoff", liveKickoff());
    assert.equal(Number(page.live_fixture?.id), FIXTURE_ID);
    assert.equal(page.player_status.fixture_lifecycle?.state, "live");
  });

  test(`live update keeps the live fixture when ${order.join(" then ")}`, async () => {
    const page = await runOrder(order, "live", liveKickoff());
    assert.equal(Number(page.live_fixture?.id), FIXTURE_ID);
    assert.notEqual(page.live_fixture, null);
  });

  test(`full time does not drop the tracked fixture when ${order.join(" then ")}`, async () => {
    const page = await runOrder(order, "finished", finishedKickoff());
    assert.equal(page.player_status.fixture_lifecycle?.state, "finished");
    assert.equal(Number(page.player_status.fixture_lifecycle?.fixture_id), FIXTURE_ID);
    assert.equal(page.live_fixture, null);
    assert.equal(page.player_status.post_match_refresh?.active, false);
    assert.equal(page.player_status.post_match_refresh?.completed, true);
  });

  test(`cleared live stays cleared when ${order.join(" then ")}`, async () => {
    const page = await runOrder(order, "finished", clearedKickoff());
    assert.equal(page.live_fixture, null);
    assert.equal(page.player_status.post_match_refresh?.active, false);
  });
}
