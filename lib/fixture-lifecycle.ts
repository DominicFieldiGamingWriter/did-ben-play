export type FixtureLifecycleState = "scheduled" | "team_sheet_confirmed" | "live" | "awaiting_final" | "finished" | "cancelled" | "unknown";

export const LIVE_FIXTURE_MAX_AGE_MS = 4 * 60 * 60 * 1000;

const STATUS_ALIASES: Record<string, string> = {
  ht: "halftime",
  halftime: "halftime",
  pause: "halftime",
  interval: "halftime",
  firsthalf: "1sthalf",
  "1sthalf": "1sthalf",
  secondhalf: "2ndhalf",
  "2ndhalf": "2ndhalf",
  et: "extratime",
  extratime: "extratime",
  extra: "extratime",
  overtime: "extratime",
  breakinet: "extratime",
  etht: "extratime",
  etbreak: "extratime",
  pen: "penaltyshootout",
  pens: "penaltyshootout",
  penalties: "penaltyshootout",
  penaltyshootout: "penaltyshootout",
  pso: "penaltyshootout",
  ft: "finished",
  fulltime: "finished",
  finished: "finished",
  aet: "aet",
  afterextratime: "aet",
  ap: "ap",
  afterpenalties: "ap"
};

const PERIOD_STATUSES: Record<string, string> = {
  "1t": "1sthalf",
  "1h": "1sthalf",
  p1: "1sthalf",
  ht: "halftime",
  pause: "halftime",
  interval: "halftime",
  "2t": "2ndhalf",
  "2h": "2ndhalf",
  p2: "2ndhalf",
  ft: "finished",
  fulltime: "finished",
  et: "extratime",
  extratime: "extratime",
  etht: "extratime",
  breakinet: "extratime",
  etbreak: "extratime",
  pen: "penaltyshootout",
  pens: "penaltyshootout",
  penalties: "penaltyshootout",
  pso: "penaltyshootout",
  aet: "aet",
  afterextratime: "aet",
  ap: "ap",
  afterpenalties: "ap"
};

const STATUS_RANK: Record<string, number> = {
  live: 1,
  inprogress: 1,
  inplay: 1,
  "1sthalf": 2,
  firsthalf: 2,
  halftime: 3,
  "2ndhalf": 4,
  secondhalf: 4,
  extratime: 5,
  overtime: 5,
  penaltyshootout: 6,
  finished: 7,
  complete: 7,
  completed: 7,
  fulltime: 7,
  ft: 7,
  aet: 7,
  afterextratime: 7,
  ap: 7,
  afterpenalties: 7
};

const IN_PLAY_FT_FALLBACK_STATUSES = new Set(["live", "inprogress", "inplay", "1sthalf", "halftime", "2ndhalf"]);
const EXTRA_TIME_OR_PENALTY_STATUSES = new Set(["extratime", "overtime", "penaltyshootout"]);
const STOPPED_STATUSES = new Set(["cancelled", "canceled", "postponed", "abandoned", "suspended", "interrupted"]);

function compactToken(value: unknown): string {
  return String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function rawFixtureStatus(fixture: any): string {
  const status = compactToken(fixture?.status ?? fixture?.time?.status ?? fixture?.event_status ?? "");
  return STATUS_ALIASES[status] ?? status;
}

function periodFixtureStatus(fixture: any): string {
  return PERIOD_STATUSES[compactToken(fixture?.period)] ?? "";
}

export function normaliseFixtureStatus(fixture: any): string {
  const status = rawFixtureStatus(fixture);
  const period = periodFixtureStatus(fixture);
  if (!period) return status;
  if (STOPPED_STATUSES.has(status)) return status;
  if (!status) return period;
  if (period === "finished") {
    return IN_PLAY_FT_FALLBACK_STATUSES.has(status) ? "finished" : status;
  }
  if ((period === "aet" || period === "ap") && (STATUS_RANK[status] ?? 0) < 7) return period;
  if (EXTRA_TIME_OR_PENALTY_STATUSES.has(status) && period === "finished") return status;
  return (STATUS_RANK[period] ?? 0) > (STATUS_RANK[status] ?? 0) ? period : status;
}

export function applyCanonicalLiveStatus(fixture: any): any {
  if (!fixture || typeof fixture !== "object") return fixture;
  const status = normaliseFixtureStatus(fixture);
  if (!status) return fixture;
  const stored = compactToken(fixture?.status);
  if (stored === status) return fixture;
  return { ...fixture, status };
}
function fixtureId(fixture: any): number {
  const id = Number(fixture?.id ?? fixture?.event_id);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}
function fixtureHasValidScore(fixture: any): boolean {
  const homeValue = fixture?.home_score ?? fixture?.score?.home ?? fixture?.scores?.home ?? fixture?.home_team_score;
  const awayValue = fixture?.away_score ?? fixture?.score?.away ?? fixture?.scores?.away ?? fixture?.away_team_score;
  if (homeValue === null || homeValue === undefined || homeValue === "" ||
      awayValue === null || awayValue === undefined || awayValue === "") return false;
  const home = Number(homeValue), away = Number(awayValue);
  return Number.isFinite(home) && home >= 0 && Number.isFinite(away) && away >= 0;
}
const FINAL_STATUSES = new Set(["finished","complete","completed","fulltime","ft","aet","ap","afterextratime","afterpenalties"]);
const LIVE_STATUSES = new Set(["live","inprogress","inplay","1sthalf","halftime","2ndhalf","extratime","penaltyshootout","overtime"]);
const CANCELLED_STATUSES = new Set(["cancelled","canceled","postponed","abandoned"]);
const CONFIRMED_SELECTION_STATUSES = new Set(["confirmed_start","confirmed_bench","confirmed_not_in_squad"]);

export function isFinalFixture(fixture: any, expectedId?: number): boolean {
  return (!expectedId || fixtureId(fixture) === expectedId) &&
    FINAL_STATUSES.has(normaliseFixtureStatus(fixture)) && fixtureHasValidScore(fixture);
}
export function isLiveFixture(fixture: any, now = Date.now()): boolean {
  const status = normaliseFixtureStatus(fixture);
  if (!LIVE_STATUSES.has(status)) return false;
  if (EXTRA_TIME_OR_PENALTY_STATUSES.has(status)) return true;
  const kickoff = getFixtureKickoff(fixture);
  if (!kickoff) return true;
  const kickoffMs = Date.parse(kickoff);
  if (!Number.isFinite(kickoffMs)) return true;
  return now - kickoffMs <= LIVE_FIXTURE_MAX_AGE_MS;
}
export function isCancelledFixture(fixture: any): boolean {
  return CANCELLED_STATUSES.has(normaliseFixtureStatus(fixture));
}
export function getFixtureLifecycleState(fixture: any, selectionStatus: any = null, now = Date.now()): FixtureLifecycleState {
  const status = normaliseFixtureStatus(fixture);
  if (isCancelledFixture(fixture)) return "cancelled";
  if (isFinalFixture(fixture)) return "finished";
  if (isLiveFixture(fixture, now)) return "live";
  const id = fixtureId(fixture);
  const selectionId = Number(selectionStatus?.lineup_fixture_id);
  const selection = String(selectionStatus?.status ?? selectionStatus?.type ?? "").trim().toLowerCase();
  if (id > 0 && selectionId === id && CONFIRMED_SELECTION_STATUSES.has(selection)) return "team_sheet_confirmed";
  const kickoff = fixture?.time?.kickoff_at ?? fixture?.time?.start_time ?? fixture?.kickoff_at ??
    fixture?.kickoff ?? fixture?.event_date ?? fixture?.date ?? fixture?.start_time;
  const kickoffMs = typeof kickoff === "string" ? Date.parse(kickoff) : NaN;
  if (["notstarted","scheduled","fixture","upcoming"].includes(status) ||
      (Number.isFinite(kickoffMs) && kickoffMs > now)) return "scheduled";
  return "unknown";
}

export function isFixtureInLineupWindow(
  fixture: any,
  now = Date.now(),
  lookbackMinutes = 105,
  lookaheadMinutes = 65
): boolean {
  if (!fixtureId(fixture) || isCancelledFixture(fixture)) return false;
  const status = normaliseFixtureStatus(fixture);
  if (FINAL_STATUSES.has(status)) return false;
  const kickoff =
    fixture?.time?.kickoff_at ??
    fixture?.time?.start_time ??
    fixture?.kickoff_at ??
    fixture?.kickoff ??
    fixture?.event_date ??
    fixture?.date ??
    fixture?.start_time;
  const kickoffMs = typeof kickoff === "string" ? Date.parse(kickoff) : NaN;
  if (!Number.isFinite(kickoffMs)) return false;
  const minutesUntilKickoff = (kickoffMs - now) / 60000;
  return minutesUntilKickoff >= -lookbackMinutes && minutesUntilKickoff <= lookaheadMinutes;
}

export function wasFixtureCancelled(
  fixture: any,
  cancelledFixtures: any[]
): boolean {
  const id = fixtureId(fixture);
  if (!id || !Array.isArray(cancelledFixtures)) return false;

  const record = cancelledFixtures.find((item: any) =>
    Number(item?.fixture_id ?? item?.id) === id
  );
  if (!record) return false;

  const currentKickoff =
    fixture?.time?.kickoff_at ??
    fixture?.time?.start_time ??
    fixture?.kickoff_at ??
    fixture?.kickoff ??
    fixture?.event_date ??
    fixture?.date ??
    fixture?.start_time;
  const previousKickoff = record?.kickoff_at;
  const currentMs = typeof currentKickoff === "string" ? Date.parse(currentKickoff) : NaN;
  const previousMs = typeof previousKickoff === "string" ? Date.parse(previousKickoff) : NaN;

  // A postponed fixture may retain its provider ID when rearranged. Treat a
  // materially changed kickoff as a new scheduled instance of that fixture.
  if (Number.isFinite(currentMs) && Number.isFinite(previousMs)) {
    return Math.abs(currentMs - previousMs) < 60_000;
  }

  // Without both kickoff timestamps, fail closed and retain the cancellation.
  return true;
}

export function isSelectionForFixtureInstance(
  selection: any,
  fixtureId: number,
  kickoff: string | null | undefined
): boolean {
  const selectionId = Number(selection?.lineup_fixture_id);
  const storedKickoff = selection?.fixture_kickoff;
  if (selectionId !== fixtureId || typeof kickoff !== "string" || typeof storedKickoff !== "string") return false;
  const kickoffMs = Date.parse(kickoff);
  const storedKickoffMs = Date.parse(storedKickoff);
  return Number.isFinite(kickoffMs) && Number.isFinite(storedKickoffMs) &&
    Math.abs(kickoffMs - storedKickoffMs) < 60_000;
}


export function getFixtureKickoff(fixture: any): string | null {
  const value = fixture?.kickoff_at ?? fixture?.fixture_kickoff ?? fixture?.time?.kickoff_at ??
    fixture?.time?.start_time ?? fixture?.kickoff ?? fixture?.event_date ?? fixture?.date ?? fixture?.start_time;
  return typeof value === "string" && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
}
export function isSameFixtureInstance(existing: any, expectedFixtureId: number, expectedKickoff: string | null | undefined): boolean {
  const storedId = Number(existing?.fixture_id ?? existing?.lineup_fixture_id ?? existing?.id ?? existing?.event_id);
  if (!Number.isSafeInteger(expectedFixtureId) || expectedFixtureId <= 0 || storedId !== expectedFixtureId || typeof expectedKickoff !== "string") return false;
  const expectedMs = Date.parse(expectedKickoff);
  const storedKickoff = existing?.kickoff_at ?? existing?.fixture_kickoff ?? getFixtureKickoff(existing?.fixture ?? existing);
  const storedMs = typeof storedKickoff === "string" ? Date.parse(storedKickoff) : NaN;
  if (!Number.isFinite(expectedMs) || !Number.isFinite(storedMs) || Math.abs(expectedMs - storedMs) >= 60_000) return false;
  const looksLikeMonitor = typeof existing?.active === "boolean" ||
    Object.prototype.hasOwnProperty.call(existing ?? {}, "attempts") ||
    Object.prototype.hasOwnProperty.call(existing ?? {}, "completed_at");
  if (looksLikeMonitor) {
    for (const key of ["started_at", "completed_at", "cancelled_at"]) {
      const timestamp = typeof existing?.[key] === "string" ? Date.parse(existing[key]) : NaN;
      if (Number.isFinite(timestamp) && timestamp < expectedMs - 6 * 60 * 60 * 1000) return false;
    }
  }
  return true;
}
export function createPostMatchRefreshMonitor(existing: any, fixture: any, nowIso = new Date().toISOString()): any {
  const id = Number(fixture?.id ?? fixture?.event_id);
  const kickoff = getFixtureKickoff(fixture);
  if (!Number.isSafeInteger(id) || id <= 0 || !kickoff) return existing ?? null;
  const sameInstance = isSameFixtureInstance(existing, id, kickoff);
  const previous = sameInstance && existing && typeof existing === "object" ? existing : {};
  if (sameInstance && (previous.completed === true || previous.cancelled === true)) return { ...previous, fixture_id: id, kickoff_at: kickoff, fixture };
  const startedAt = typeof previous.started_at === "string" && Number.isFinite(Date.parse(previous.started_at)) ? previous.started_at : nowIso;
  return {
    ...previous, active: true, completed: false, cancelled: false, fixture_id: id, kickoff_at: kickoff, fixture,
    started_at: sameInstance ? startedAt : nowIso,
    last_checked_at: sameInstance ? previous.last_checked_at ?? null : null,
    next_check_at: sameInstance ? previous.next_check_at ?? null : null,
    completed_at: null, cancelled_at: null,
    attempts: sameInstance && Number.isSafeInteger(Number(previous.attempts)) ? Math.max(0, Number(previous.attempts)) : 0,
    awaiting_final_attempts: sameInstance && Number.isSafeInteger(Number(previous.awaiting_final_attempts)) ? Math.max(0, Number(previous.awaiting_final_attempts)) : 0,
    last_error: sameInstance ? previous.last_error ?? null : null,
    lifecycle_state: sameInstance ? previous.lifecycle_state ?? "live" : "live"
  };
}
export function hasFixtureProgress(previousFixture: any, currentFixture: any): boolean {
  if (!previousFixture || !currentFixture) return true;
  if (normaliseFixtureStatus(previousFixture) !== normaliseFixtureStatus(currentFixture)) return true;
  const pairs = [
    [previousFixture?.home_score ?? previousFixture?.score?.home ?? previousFixture?.scores?.home, currentFixture?.home_score ?? currentFixture?.score?.home ?? currentFixture?.scores?.home],
    [previousFixture?.away_score ?? previousFixture?.score?.away ?? previousFixture?.scores?.away, currentFixture?.away_score ?? currentFixture?.score?.away ?? currentFixture?.scores?.away]
  ];
  for (const [before, after] of pairs) {
    if (before !== null && before !== undefined && before !== "" && after !== null && after !== undefined && after !== "" &&
        Number.isFinite(Number(before)) && Number.isFinite(Number(after)) && Number(before) !== Number(after)) return true;
  }
  const beforeMinute = Number(previousFixture?.current_minute ?? previousFixture?.minute ?? previousFixture?.time?.minute);
  const afterMinute = Number(currentFixture?.current_minute ?? currentFixture?.minute ?? currentFixture?.time?.minute);
  if (Number.isFinite(beforeMinute) && Number.isFinite(afterMinute) && afterMinute !== beforeMinute) return true;
  const beforeIncidents = Array.isArray(previousFixture?.incidents) ? previousFixture.incidents.length : 0;
  const afterIncidents = Array.isArray(currentFixture?.incidents) ? currentFixture.incidents.length : 0;
  return afterIncidents !== beforeIncidents;
}
export const AWAITING_FINAL_AFTER_MS = 125 * 60 * 1000;
export const EXTRA_TIME_AWAITING_FINAL_AFTER_MS = 165 * 60 * 1000;
export function isAwaitingFinalStatus(currentFixture: any, kickoff: string, now: number | string = Date.now(), previousFixture: any = null): boolean {
  const kickoffMs = Date.parse(kickoff);
  const nowMs = typeof now === "string" ? Date.parse(now) : now;
  if (!Number.isFinite(kickoffMs) || !Number.isFinite(nowMs) || nowMs - kickoffMs < (["extratime", "penaltyshootout", "overtime"].includes(normaliseFixtureStatus(currentFixture)) ? EXTRA_TIME_AWAITING_FINAL_AFTER_MS : AWAITING_FINAL_AFTER_MS) ||
      !isLiveFixture(currentFixture, nowMs) || !previousFixture) return false;
  const id = fixtureId(currentFixture);
  if (id && !isSameFixtureInstance(previousFixture, id, kickoff)) return false;
  return !hasFixtureProgress(previousFixture, currentFixture);
}
export function getPostMatchRetryDelayMs(_awaitingFinalAttempts: number): number {
  return 5 * 60 * 1000;
}
export function isPostMatchRetryDue(monitor: any, now = Date.now(), fallbackIntervalMs = 5 * 60 * 1000): boolean {
  const next = typeof monitor?.next_check_at === "string" ? Date.parse(monitor.next_check_at) : NaN;
  if (Number.isFinite(next)) return now >= next - 60 * 1000;
  const checked = typeof monitor?.last_checked_at === "string" ? Date.parse(monitor.last_checked_at) : NaN;
  return !Number.isFinite(checked) || now - checked >= fallbackIntervalMs;
}
