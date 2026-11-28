export type FixtureLifecycleState = "scheduled" | "team_sheet_confirmed" | "live" | "finished" | "cancelled" | "unknown";

export function normaliseFixtureStatus(fixture: any): string {
  return String(fixture?.status ?? fixture?.time?.status ?? fixture?.event_status ?? "")
    .trim().toLowerCase().replace(/[^a-z0-9]/g, "");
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
const FINAL_STATUSES = new Set(["finished","complete","completed","fulltime","ft","afterextratime","aet","afterpenalties","ap"]);
const LIVE_STATUSES = new Set(["live","inprogress","inplay","1sthalf","halftime","2ndhalf","extratime","penaltyshootout","overtime"]);
const CANCELLED_STATUSES = new Set(["cancelled","canceled","postponed","abandoned"]);
const CONFIRMED_SELECTION_STATUSES = new Set(["confirmed_start","confirmed_bench","confirmed_not_in_squad"]);

export function isFinalFixture(fixture: any, expectedId?: number): boolean {
  return (!expectedId || fixtureId(fixture) === expectedId) &&
    FINAL_STATUSES.has(normaliseFixtureStatus(fixture)) && fixtureHasValidScore(fixture);
}
export function isLiveFixture(fixture: any): boolean {
  return LIVE_STATUSES.has(normaliseFixtureStatus(fixture));
}
export function isCancelledFixture(fixture: any): boolean {
  return CANCELLED_STATUSES.has(normaliseFixtureStatus(fixture));
}
export function getFixtureLifecycleState(fixture: any, selectionStatus: any = null, now = Date.now()): FixtureLifecycleState {
  const status = normaliseFixtureStatus(fixture);
  if (isCancelledFixture(fixture)) return "cancelled";
  if (isFinalFixture(fixture)) return "finished";
  if (isLiveFixture(fixture)) return "live";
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
