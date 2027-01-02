import { revalidatePath, revalidateTag } from "next/cache";
import { getSupabaseAdmin } from "./supabase";
import { getEvent, getFixtureIncidents, getFixturePlayerStats, getLineups, getUpcomingFixturesForTeam } from "./bsd";
import { buildLivePlayerStatus, normaliseIncidents, refreshPlayerPage } from "./refresh";
import { resolvePlayerOddsForRefresh } from "./propline";
import { sameField } from "./player-page-write";
import { resolveTeamSheetStatus } from "./status";
import { WAITING_FOR_OFFICIAL_LINEUP_EN } from "./lineup-copy";
import { hasVerifiedConfirmedTeamSheet, getConfirmedTeamSheetDiagnostics } from "./confirmed-starting-xi";
import { trackBsdRefreshRun, withBsdUsageContext } from "./bsd-usage";
import { getSharedLiveFixture, registerSharedLiveFixtures } from "./shared-live-fixtures";
import { filterUpcomingFixtures } from "./upcoming-fixture-groups";
import { applyCanonicalLiveStatus, createPostMatchRefreshMonitor, getPostMatchRetryDelayMs, isAwaitingFinalStatus, isCancelledFixture, isFinalFixture, isFixtureInLineupWindow, isLiveFixture, isPostMatchRetryDue, isSameFixtureInstance, isSelectionForFixtureInstance, normaliseFixtureStatus, wasFixtureCancelled } from "./fixture-lifecycle";
const PAGE_TAG = "ben-player-page";
const IDLE_REFRESH_MS = 6 * 60 * 60 * 1000;
const DISCOVERY_MS = 3 * 60 * 60 * 1000;
const LIVE_MS = 5 * 60 * 1000;
const STATS_MS = 15 * 60 * 1000;
const POST_START_MS = 105 * 60 * 1000;
const POST_RETRY_MS = 5 * 60 * 1000;
const obj = (v: any): any => v && typeof v === "object" && !Array.isArray(v) ? v : {};
const idOf = (v: any): number => { const n = Number(v?.id ?? v?.event_id); return Number.isSafeInteger(n) && n > 0 ? n : 0; };
const kickoffOf = (v: any): string | null => { const d = v?.time?.kickoff_at ?? v?.time?.start_time ?? v?.kickoff_at ?? v?.kickoff ?? v?.event_date ?? v?.date ?? v?.start_time; return typeof d === "string" && Number.isFinite(Date.parse(d)) ? d : null; };
const statusOf = normaliseFixtureStatus;
function isFinal(v: any, id: number): boolean {
  return isFinalFixture(v, id);
}
function isLive(v: any): boolean {
  return isLiveFixture(v);
}
function isDefinitive(v: any, id: number, kickoff: string): boolean {
  return isSelectionForFixtureInstance(v, id, kickoff) &&
    ["confirmed_start","confirmed_bench","confirmed_not_in_squad"].includes(String(v?.status ?? v?.type ?? "")) &&
    hasVerifiedConfirmedTeamSheet(v?.lineup_data, kickoff);
}
async function claim(key: string, seconds: number): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin().rpc("claim_bsd_worker_lock", { p_job_key: key, p_lease_seconds: seconds });
  if (error) throw new Error("Worker lock claim failed: " + error.message);
  return data === true;
}
async function release(key: string, failure: string | null = null) {
  const { error } = await getSupabaseAdmin().from("bsd_worker_locks").update({
    lease_until: new Date(0).toISOString(), last_completed_at: new Date().toISOString(),
    last_error: failure, updated_at: new Date().toISOString()
  }).eq("job_key", key);
  if (error) console.error("BSD_WORKER_LOCK_RELEASE_FAILED", key, error.message);
}
async function refreshOddsOnly(snapshot: any) {
  const status = obj(snapshot.player_status);
  const result = await resolvePlayerOddsForRefresh(status.player_odds, {
    existingRefresh: status.player_odds_refresh,
    storedFixtures: snapshot.next_fixtures,
    fixtureListLoaded: false
  });
  const oddsChanged = !sameField(result.odds ?? null, status.player_odds ?? null);
  const refreshChanged = !sameField(result.refresh ?? null, status.player_odds_refresh ?? null);
  if (!oddsChanged && !refreshChanged) return snapshot;
  const saved = await savePage(snapshot, {
    player_status: {
      ...status,
      player_odds: result.odds,
      player_odds_refresh: result.refresh
    }
  });
  if (!saved) return snapshot;
  if (oddsChanged) await refreshView();
  return readPage();
}
async function readPage() {
  const { data, error } = await getSupabaseAdmin().from("player_page")
    .select("id, player_id, player_name, team_id, team_name, live_fixture, last_fixture, next_fixtures, player_status, updated_at, last_full_refresh_at, last_fixture_discovery_at")
    .eq("id", 1).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Player page row is missing.");
  return data;
}
async function savePage(snapshot: any, patch: Record<string, any>) {
  const { data, error } = await getSupabaseAdmin().from("player_page").update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", 1).eq("updated_at", snapshot.updated_at).select("id").maybeSingle();
  if (error) throw error;
  return Boolean(data);
}
async function refreshView() {
  revalidateTag(PAGE_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/en-uk");
  revalidatePath("/matches");
  revalidatePath("/stats");
  revalidatePath("/sitemap.xml");
  revalidatePath("/en-uk/matches");
  revalidatePath("/en-uk/stats");
}
async function markFixtureCancelled(snapshot: any, eventId: number, kickoff: string, event: any) {
  const pageStatus = obj(snapshot.player_status);
  const previousSelection = obj(pageStatus.next_match);
  const providerStatus = statusOf(event);
  const postponed = providerStatus === "postponed";
  const checkedAt = new Date().toISOString();
  const selectionMatches = isSelectionForFixtureInstance(previousSelection, eventId, kickoff);
  const nextMatch = selectionMatches ? {
    ...previousSelection,
    status: postponed ? "fixture_postponed" : "fixture_cancelled",
    type: postponed ? "fixture_postponed" : "fixture_cancelled",
    phase: "team_news",
    tone: "warning",
    label: postponed ? "FIXTURE POSTPONED" : "FIXTURE CANCELLED",
    pillLabel: postponed ? "Postponed" : "Cancelled",
    reason: postponed
      ? "The fixture has been postponed. Waiting for a confirmed rearranged date."
      : "The fixture has been cancelled or abandoned."
  } : previousSelection;
  const monitor = obj(pageStatus.post_match_refresh);
  const monitorMatches = isSameFixtureInstance(monitor, eventId, kickoff);
  const liveMatches = isSameFixtureInstance(snapshot.live_fixture, eventId, kickoff);
  const previousCancelled = Array.isArray(pageStatus.cancelled_fixtures) ? pageStatus.cancelled_fixtures : [];
  const cancelledFixtures = [
    ...previousCancelled.filter((item: any) => Number(item?.fixture_id ?? item?.id) !== eventId),
    { fixture_id: eventId, kickoff_at: kickoff, provider_status: providerStatus, cancelled_at: checkedAt }
  ].slice(-20);
  const fixtureLifecycle = monitorMatches || liveMatches || !Number(monitor.fixture_id)
    ? { fixture_id: eventId, kickoff_at: kickoff, state: "cancelled", provider_status: providerStatus, updated_at: checkedAt }
    : pageStatus.fixture_lifecycle ?? null;
  const cancellationBase = createPostMatchRefreshMonitor(monitorMatches ? monitor : null, { id: eventId, date: kickoff }, checkedAt);
  const postMatchRefresh = monitorMatches || liveMatches
    ? { ...cancellationBase, active: false, completed: false, cancelled: true,
        cancelled_at: checkedAt, fixture_id: eventId, kickoff_at: kickoff, fixture: null,
        last_checked_at: checkedAt, next_check_at: null, last_error: null, lifecycle_state: "cancelled" }
    : monitor;
  const patch: Record<string, any> = {
    next_fixtures: filterUpcomingFixtures(snapshot.next_fixtures, Date.now(), eventId),
    player_status: {
      ...pageStatus,
      next_match: nextMatch,
      fixture_lifecycle: fixtureLifecycle,
      cancelled_fixtures: cancelledFixtures,
      post_match_refresh: postMatchRefresh
    }
  };
  if (liveMatches) patch.live_fixture = null;
  const saved = await savePage(snapshot, patch);
  if (saved) await refreshView();
  return { action: saved ? (postponed ? "fixture_postponed" : "fixture_cancelled") : "write_conflict", fixture_id: eventId };
}
function due(value: any, interval: number) {
  const t = typeof value === "string" ? Date.parse(value) : NaN;
  return !Number.isFinite(t) || Date.now() - t >= interval;
}
async function discoverFixtures(snapshot: any) {
  const teamId = Number(snapshot.team_id);
  if (!Number.isSafeInteger(teamId) || teamId <= 0) return { action: "missing_team_id" };
  const national = obj(obj(snapshot.player_status).national_team_reference);
  const nationalId = Number(national.id);
  const tasks = [withBsdUsageContext({ job_type: "fixture_discovery" }, () => getUpcomingFixturesForTeam(teamId))];
  if (Number.isSafeInteger(nationalId) && nationalId > 0 && nationalId !== teamId) {
    tasks.push(withBsdUsageContext({ job_type: "fixture_discovery" }, () => getUpcomingFixturesForTeam(nationalId)));
  }
  const [club, country = []] = await Promise.all(tasks);
  const now = Date.now();
  const newFixtures = [
    ...club.map((f: any) => ({ ...f, tracked_team_id: teamId, tracked_team_name: snapshot.team_name, tracked_team_type: "club", fixture_source: "bsd" })),
    ...country.map((f: any) => ({ ...f, tracked_team_id: nationalId, tracked_team_name: national.name ?? "", tracked_team_type: "national", fixture_source: "bsd" }))
  ].filter((f: any) => idOf(f) && kickoffOf(f) && Date.parse(kickoffOf(f)!) > now);
  const byId = new Map<number, any>();
  for (const f of Array.isArray(snapshot.next_fixtures) ? snapshot.next_fixtures : []) {
    const id = idOf(f), date = kickoffOf(f);
    if (id && date && Date.parse(date) > now) byId.set(id, f);
  }
  for (const f of newFixtures) byId.set(idOf(f), { ...(byId.get(idOf(f)) ?? {}), ...f });
  const upcoming = [...byId.values()].sort((a,b) => Date.parse(kickoffOf(a)!) - Date.parse(kickoffOf(b)!)).slice(0,12);
  const saved = await savePage(snapshot, { next_fixtures: upcoming, last_fixture_discovery_at: new Date().toISOString() });
  if (saved) await refreshView();
  return { action: saved ? "fixtures_discovered" : "write_conflict", fixture_count: upcoming.length };
}
async function updateLive(snapshot: any, fixture: any, eventId: number, kickoff: string, knownEvent?: any, sharedRecord?: any) {
  if (!sharedRecord && !due(fixture?.targeted_checked_at, LIVE_MS - 30000)) return { action: "live_not_due" };
  const sharedSnapshot = sharedRecord?.snapshot ?? null;
  const event = applyCanonicalLiveStatus(sharedSnapshot ?? knownEvent ?? await withBsdUsageContext({ job_type: "live_match_status", fixture_id: eventId }, () => getEvent(eventId)));
  if (!event) throw new Error("BSD did not return the tracked match.");
  if (isCancelledFixture(event)) return markFixtureCancelled(snapshot, eventId, kickoff, event);
  const now = Date.now(), checkedAt = new Date(now).toISOString();
  const pageStatus = obj(snapshot.player_status), monitor = obj(pageStatus.post_match_refresh);
  if (isFinal(event, eventId) && now < Date.parse(kickoff) + POST_START_MS) {
    const updated = { ...fixture, ...event, id: eventId, date: kickoff, targeted_checked_at: checkedAt };
    const nextMonitor = { ...createPostMatchRefreshMonitor(monitor, updated, checkedAt),
      active: true, completed: false, fixture: updated, next_check_at: new Date(Date.parse(kickoff) + POST_START_MS).toISOString() };
    const saved = await savePage(snapshot, {
      next_fixtures: filterUpcomingFixtures(snapshot.next_fixtures, now, eventId),
      live_fixture: updated,
      player_status: {
        ...pageStatus,
        fixture_lifecycle: { fixture_id: eventId, kickoff_at: kickoff, state: "finished", provider_status: statusOf(event), updated_at: checkedAt },
        post_match_refresh: { ...nextMonitor, lifecycle_state: "finished" }
      }
    });
    if (saved) await refreshView();
    return { action: saved ? "full_time_waiting_for_post_match_window" : "write_conflict" };
  }
  const refreshStats = sharedSnapshot ? false : due(fixture?.player_stats_checked_at, STATS_MS);
  const [rawIncidents, stats] = sharedSnapshot
    ? [sharedSnapshot.raw_incidents ?? sharedSnapshot.incidents ?? [], sharedSnapshot.player_stats ?? []]
    : await Promise.all([
        withBsdUsageContext({ job_type: "live_match_incidents", fixture_id: eventId }, () => getFixtureIncidents(eventId)),
        refreshStats ? withBsdUsageContext({ job_type: "live_player_stats", fixture_id: eventId }, () => getFixturePlayerStats(eventId)) : Promise.resolve(fixture?.player_stats ?? [])
      ]);
  const incidents = sharedSnapshot && Array.isArray(sharedSnapshot.incidents)
    ? sharedSnapshot.incidents
    : await withBsdUsageContext({ job_type: "live_match_incidents", fixture_id: eventId }, () => normaliseIncidents(rawIncidents));
  const playerStats = Array.isArray(stats) ? stats : [];
  const base = { ...fixture, ...event, id: eventId, date: kickoff, incidents, player_stats: playerStats,
    targeted_checked_at: sharedRecord?.checked_at ?? checkedAt,
    player_stats_checked_at: sharedSnapshot?.player_stats_checked_at ?? (refreshStats ? checkedAt : fixture?.player_stats_checked_at ?? null) };
  const liveSelectionCandidates = [pageStatus.live_match, pageStatus.next_match]
    .filter((selection: any) => selection && typeof selection === "object");
  const matchingLiveSelections = liveSelectionCandidates.filter((selection: any) =>
    isSelectionForFixtureInstance(selection, eventId, kickoff)
  );
  const liveSelectionStatus = matchingLiveSelections.find((selection: any) =>
    isDefinitive(selection, eventId, kickoff)
  ) ?? matchingLiveSelections.find((selection: any) =>
    String(selection?.status ?? selection?.type ?? "") === "lineup_pending"
  ) ?? null;
  const liveStatus = await withBsdUsageContext({ job_type: "live_player_status", fixture_id: eventId },
    () => buildLivePlayerStatus(Number(snapshot.player_id), String(snapshot.player_name ?? ""), base, {
      incidents: rawIncidents,
      playerStats,
      selectionStatus: liveSelectionStatus
    }));
  const updated = { ...base, player_status: liveStatus };
  const nextMonitor = { ...createPostMatchRefreshMonitor(monitor, updated, checkedAt),
    active: true, completed: false, fixture: updated, last_checked_at: checkedAt,
    next_check_at: new Date(Date.parse(kickoff) + POST_START_MS).toISOString() };
  const saved = await savePage(snapshot, {
    next_fixtures: filterUpcomingFixtures(snapshot.next_fixtures, now, eventId),
    live_fixture: updated,
    player_status: {
      ...pageStatus,
      live_match: liveSelectionStatus ?? pageStatus.live_match ?? null,
      fixture_lifecycle: { fixture_id: eventId, kickoff_at: kickoff, state: "live", provider_status: statusOf(event), updated_at: checkedAt },
      post_match_refresh: { ...nextMonitor, lifecycle_state: "live" }
    }
  });
  if (saved) await refreshView();
  return { action: saved ? "live_updated" : "write_conflict", fixture_id: eventId };
}
async function postMatchCheck(snapshot: any, fixture: any, eventId: number, kickoff: string, knownEvent?: any) {
  const pageStatus = obj(snapshot.player_status);
  const storedMonitor = obj(pageStatus.post_match_refresh);
  const sameInstance = isSameFixtureInstance(storedMonitor, eventId, kickoff);
  const monitor = sameInstance ? storedMonitor :
    createPostMatchRefreshMonitor(null, { ...fixture, id: eventId, date: kickoff }, new Date().toISOString());
  if (sameInstance && (monitor.completed === true || monitor.cancelled === true)) {
    return { action: monitor.completed ? "post_match_already_completed" : "post_match_already_cancelled", fixture_id: eventId };
  }
  if (Date.now() < Date.parse(kickoff) + POST_START_MS) return { action: "post_match_not_due" };
  if (!isPostMatchRetryDue(monitor, Date.now(), POST_RETRY_MS - 5000)) {
    return { action: monitor.lifecycle_state === "awaiting_final" ? "awaiting_final_retry_not_due" : "post_match_retry_not_due",
      fixture_id: eventId, next_check_at: monitor.next_check_at ?? null };
  }
  const event = knownEvent ?? await withBsdUsageContext({ job_type: "post_match_status", fixture_id: eventId }, () => getEvent(eventId));
  if (!event) throw new Error("BSD did not return the tracked post-match event.");
  if (isCancelledFixture(event)) return markFixtureCancelled(snapshot, eventId, kickoff, event);

  const checkedAt = new Date().toISOString();
  if (!isFinal(event, eventId)) {
    const currentFixture = { ...fixture, ...event, id: eventId, date: kickoff, targeted_checked_at: checkedAt };
    const previousFixture = sameInstance && monitor.fixture ? monitor.fixture : fixture;
    const awaitingFinal = isAwaitingFinalStatus(currentFixture, kickoff, Date.parse(checkedAt), previousFixture);
    const attempts = Number(monitor.attempts ?? 0) + 1;
    const awaitingFinalAttempts = awaitingFinal ? Number(monitor.awaiting_final_attempts ?? 0) + 1 : 0;
    const retryDelay = awaitingFinal ? getPostMatchRetryDelayMs(awaitingFinalAttempts) : POST_RETRY_MS;
    const lifecycleState = awaitingFinal ? "awaiting_final" : (isLive(event) ? "live" : "unknown");
    const nextMonitor = { ...createPostMatchRefreshMonitor(monitor, currentFixture, checkedAt),
      active: true, completed: false, cancelled: false, fixture_id: eventId, kickoff_at: kickoff,
      fixture: currentFixture, started_at: monitor.started_at ?? checkedAt, last_checked_at: checkedAt,
      next_check_at: new Date(Date.parse(checkedAt) + retryDelay).toISOString(),
      attempts, awaiting_final_attempts: awaitingFinalAttempts, completed_at: null, cancelled_at: null,
      last_error: null, lifecycle_state: lifecycleState };
    const patch: Record<string, any> = {
      next_fixtures: filterUpcomingFixtures(snapshot.next_fixtures, Date.parse(checkedAt), eventId),
      player_status: { ...pageStatus,
      fixture_lifecycle: { fixture_id: eventId, kickoff_at: kickoff, state: lifecycleState, provider_status: statusOf(event), updated_at: checkedAt },
      post_match_refresh: nextMonitor } };
    // Preserve the last reliable player status while the provider remains stale.
    if (!awaitingFinal) patch.live_fixture = currentFixture;
    const saved = await savePage(snapshot, patch);
    if (saved) await refreshView();
    return { action: saved ? (awaitingFinal ? "awaiting_final" : "waiting_for_final_status") : "write_conflict",
      fixture_id: eventId, attempts, awaiting_final_attempts: awaitingFinalAttempts, next_check_at: nextMonitor.next_check_at };
  }

  const startedAt = Date.now();
  try {
    await withBsdUsageContext({ job_type: "post_match_reconciliation", fixture_id: eventId }, () => refreshPlayerPage());
    const refreshed = await readPage();
    if (!isSameFixtureInstance(refreshed.last_fixture, eventId, kickoff) || !isFinal(refreshed.last_fixture, eventId)) {
      throw new Error("Full reconciliation did not confirm this exact fixture instance as the latest finished match with a valid score.");
    }
    const rs = obj(refreshed.player_status), completedAt = new Date().toISOString();
    const saved = await savePage(refreshed, { live_fixture: null, player_status: { ...rs,
      fixture_lifecycle: { fixture_id: eventId, kickoff_at: kickoff, state: "finished", provider_status: statusOf(event), updated_at: completedAt },
      post_match_refresh: { ...obj(rs.post_match_refresh), active: false, completed: true, cancelled: false,
        fixture_id: eventId, kickoff_at: kickoff, completed_at: completedAt, last_checked_at: completedAt,
        next_check_at: null, fixture: null, last_error: null, lifecycle_state: "finished" } } });
    if (!saved) throw new Error("Concurrent update prevented saving post-match completion.");
    trackBsdRefreshRun({ started_at: new Date(startedAt).toISOString(), finished_at: completedAt,
      duration_ms: Date.now() - startedAt, result: "success", provider_code: null });
    await refreshView();
    return { action: "post_match_reconciled", fixture_id: eventId };
  } catch (error) {
    const latest = await readPage().catch(() => snapshot);
    const ls = obj(latest.player_status), lm = obj(ls.post_match_refresh);
    const message = error instanceof Error ? error.message.slice(0, 300) : "Post-match reconciliation failed.";
    const failedAt = new Date().toISOString();
    const attempts = Number(monitor.attempts ?? 0) + 1;
    const awaitingAttempts = Number(monitor.awaiting_final_attempts ?? 0) + 1;
    const nextCheckAt = new Date(Date.parse(failedAt) + getPostMatchRetryDelayMs(awaitingAttempts)).toISOString();
    await savePage(latest, { player_status: { ...ls,
      fixture_lifecycle: { fixture_id: eventId, kickoff_at: kickoff, state: "awaiting_final", provider_status: statusOf(event), updated_at: failedAt },
      post_match_refresh: { ...lm, active: true, completed: false, cancelled: false, fixture_id: eventId,
        kickoff_at: kickoff, fixture: lm.fixture ?? monitor.fixture ?? fixture, last_checked_at: failedAt,
        next_check_at: nextCheckAt, attempts, awaiting_final_attempts: awaitingAttempts,
        completed_at: null, cancelled_at: null, last_error: message, lifecycle_state: "awaiting_final" } } });
    trackBsdRefreshRun({ started_at: new Date(startedAt).toISOString(), finished_at: new Date().toISOString(),
      duration_ms: Date.now() - startedAt, result: "error", provider_code: null });
    throw error;
  }
}
export async function runFootballScheduler() {
  const key = "main-scheduler";
  if (!(await claim(key, 270))) return { ok: true, skipped: true, reason: "already_running" };
  let failure: string | null = null;
  try {
    const snapshot = await refreshOddsOnly(await readPage()), now = Date.now(), monitor = obj(obj(snapshot.player_status).post_match_refresh);
    try {
      await registerSharedLiveFixtures([snapshot.live_fixture, ...(Array.isArray(snapshot.next_fixtures) ? snapshot.next_fixtures : [])]);
    } catch (error) {
      console.error("Shared fixture registration failed:", error);
    }
    const live = snapshot.live_fixture;
    const monitorFixtureMatches = isSameFixtureInstance(monitor, Number(monitor.fixture_id), monitor.kickoff_at) && isSameFixtureInstance(monitor.fixture, Number(monitor.fixture_id), monitor.kickoff_at);
    const tracked = live && idOf(live) ? live : (monitorFixtureMatches ? monitor.fixture : null);
    const eventId = idOf(tracked), kickoff = kickoffOf(tracked);
    if (eventId && kickoff) {
      let shared: any = null;
      try { shared = await getSharedLiveFixture(eventId, kickoff); }
      catch (error) { console.error("Shared fixture read failed:", error); }
      const sharedFresh = Boolean(shared?.checked_at && Date.now() - Date.parse(shared.checked_at) >= 0 &&
        Date.now() - Date.parse(shared.checked_at) <= 12 * 60 * 1000);
      if (now >= Date.parse(kickoff) + POST_START_MS) return { ok: true, ...(await postMatchCheck(snapshot, tracked, eventId, kickoff, sharedFresh ? shared.snapshot : undefined)) };
      if (live && idOf(live) === eventId) {
        if (sharedFresh && shared?.snapshot && ["live", "awaiting_final", "cancelled"].includes(shared.lifecycle_state)) {
          return { ok: true, ...(await updateLive(snapshot, live, eventId, kickoff, shared.snapshot, shared)) };
        }
        return { ok: true, action: "shared_live_snapshot_waiting", fixture_id: eventId };
      }
    }
    // A full refresh is not needed to discover that one of the known upcoming fixtures has kicked off.
    if (!live) {
      const started = (Array.isArray(snapshot.next_fixtures) ? snapshot.next_fixtures : [])
        .filter((f: any) => f?.fixture_source !== "fotmob" && idOf(f) && kickoffOf(f))
        .filter((f: any) => Date.parse(kickoffOf(f)!) <= now && Date.parse(kickoffOf(f)!) >= now - 6 * 60 * 60 * 1000)
        .sort((a: any,b: any) => Date.parse(kickoffOf(b)!) - Date.parse(kickoffOf(a)!));
      const cancelledFixtures = Array.isArray(obj(snapshot.player_status).cancelled_fixtures)
        ? obj(snapshot.player_status).cancelled_fixtures
        : [];
      const candidate = started.find((fixture: any) => !wasFixtureCancelled(fixture, cancelledFixtures));
      if (candidate) {
        const candidateId = idOf(candidate), candidateKickoff = kickoffOf(candidate)!;
        const postMatchWindow = now >= Date.parse(candidateKickoff) + POST_START_MS;
        const candidateMonitor = isSameFixtureInstance(monitor, candidateId, candidateKickoff) ? monitor : null;
        if (!postMatchWindow || isPostMatchRetryDue(candidateMonitor, now, POST_RETRY_MS - 5000)) {
          let shared: any = null;
          try { shared = await getSharedLiveFixture(candidateId, candidateKickoff); }
          catch (error) { console.error("Shared candidate fixture read failed:", error); }
          const sharedFresh = Boolean(shared?.checked_at && Date.now() - Date.parse(shared.checked_at) >= 0 &&
            Date.now() - Date.parse(shared.checked_at) <= 12 * 60 * 1000);
          const event = sharedFresh && shared?.snapshot &&
            ["live", "awaiting_final", "finished", "cancelled"].includes(shared.lifecycle_state)
            ? shared.snapshot : null;
          if (event && postMatchWindow) return { ok: true, ...(await postMatchCheck(snapshot,candidate,candidateId,candidateKickoff,event)) };
          if (event && (isLive(event) || isFinal(event,candidateId) || isCancelledFixture(event))) {
            return { ok: true, ...(await updateLive(snapshot,candidate,candidateId,candidateKickoff,event,shared)) };
          }
        }
      }
    }
    if (due(snapshot.last_full_refresh_at, IDLE_REFRESH_MS)) {
      const fixtures = Array.isArray(snapshot.next_fixtures) ? snapshot.next_fixtures : [];
      const lineupWindow = fixtures.some((f: any) => {
        const date = kickoffOf(f); if (!date || f?.fixture_source === "fotmob") return false;
        const minutes = (Date.parse(date) - now) / 60000; return minutes <= 65 && minutes >= -120;
      });
      if (!lineupWindow) {
        const startedAt = Date.now();
        await withBsdUsageContext({ job_type: "idle_full_refresh" }, () => refreshPlayerPage());
        trackBsdRefreshRun({ started_at: new Date(startedAt).toISOString(), finished_at: new Date().toISOString(), duration_ms: Date.now() - startedAt, result: "success", provider_code: null });
        await refreshView();
        return { ok: true, action: "idle_full_refresh" };
      }
    }
    if (due(snapshot.last_fixture_discovery_at, DISCOVERY_MS)) return { ok: true, ...(await discoverFixtures(snapshot)) };
    return { ok: true, action: "nothing_due" };
  } catch (error) {
    failure = error instanceof Error ? error.message.slice(0,300) : "Scheduler failed.";
    throw error;
  } finally {
    await release(key, failure);
  }
}
export async function runLineupWorker() {
  const snapshot = await readPage();
  const now = Date.now();
  const pageStatus = obj(snapshot.player_status);
  const existing = obj(pageStatus.next_match);
  const existingLive = obj(pageStatus.live_match);
  const lifecycle = obj(pageStatus.fixture_lifecycle);
  const currentFixtureId = idOf(snapshot.live_fixture);
  const currentFixtureKickoff = kickoffOf(snapshot.live_fixture);
  if (currentFixtureId && currentFixtureKickoff &&
      isDefinitive(existing, currentFixtureId, currentFixtureKickoff) &&
      !isDefinitive(existingLive, currentFixtureId, currentFixtureKickoff)) {
    const saved = await savePage(snapshot, {
      player_status: { ...pageStatus, live_match: existing }
    });
    if (saved) await refreshView();
    return {
      ok: true,
      action: saved ? "live_lineup_carried_forward" : "write_conflict",
      fixture_id: currentFixtureId
    };
  }
  const lineupCandidates = [
    snapshot.live_fixture ?? null,
    ...(Array.isArray(snapshot.next_fixtures) ? snapshot.next_fixtures : [])
  ];
  const fixture = lineupCandidates
    .filter((candidate: any) => {
      if (!candidate || candidate.fixture_source === "fotmob") return false;
      const id = idOf(candidate);
      const kickoff = kickoffOf(candidate);
      if (!id || !kickoff || !isFixtureInLineupWindow(candidate, now, 105, 65)) return false;
      const cancelledFixtures = Array.isArray(pageStatus.cancelled_fixtures) ? pageStatus.cancelled_fixtures : [];
      if (wasFixtureCancelled(candidate, cancelledFixtures) ||
          (lifecycle.state === "cancelled" && Number(lifecycle.fixture_id) === id &&
           wasFixtureCancelled(candidate, [{ fixture_id: lifecycle.fixture_id, kickoff_at: lifecycle.kickoff_at }]))) return false;
      if (isDefinitive(existing, id, kickoff) || isDefinitive(existingLive, id, kickoff)) return false;
      const selectionForFixture = [existingLive, existing].find((selection: any) =>
        isSelectionForFixtureInstance(selection, id, kickoff)
      ) ?? null;
      return due(selectionForFixture?.lineup_checked_at, 115000);
    })
    .sort((a: any, b: any) => Date.parse(kickoffOf(a)!) - Date.parse(kickoffOf(b)!))[0];

  if (!fixture) return { ok: true, action: "no_fixture_in_lineup_window" };
  const eventId = idOf(fixture);
  const kickoff = kickoffOf(fixture)!;
  const status = pageStatus;
  const writerKey = "player-page-writer";
  if (!(await claim(writerKey, 270))) return { ok: true, skipped: true, reason: "page_writer_busy" };
  const key = "lineup-" + eventId;
  if (!(await claim(key, 100))) {
    await release(writerKey);
    return { ok: true, skipped: true, reason: "already_running" };
  }
  let failure: string | null = null;
  try {
    let decision: any;
    let lineupData: any = null;
    try {
      lineupData = await withBsdUsageContext({ job_type: "lineup", fixture_id: eventId }, () => getLineups(eventId));
      decision = resolveTeamSheetStatus(Number(snapshot.player_id), lineupData, kickoff);
    } catch (error) {
      failure = error instanceof Error ? error.message.slice(0,300) : "Lineup request failed.";
      decision = resolveTeamSheetStatus(Number(snapshot.player_id), null, kickoff);
      decision.reason = WAITING_FOR_OFFICIAL_LINEUP_EN;
    }
    const checkedAt = new Date().toISOString();
    const result = {
      ...decision,
      lineup_fixture_id: eventId,
      lineup_checked_at: checkedAt,
      fixture_kickoff: kickoff,
      ...(hasVerifiedConfirmedTeamSheet(lineupData, kickoff) ? { lineup_data: lineupData } : {}),
      ...(String(lineupData?.status ?? lineupData?.lineup_status ?? "").trim().toLowerCase() === "confirmed" &&
          !hasVerifiedConfirmedTeamSheet(lineupData, kickoff)
        ? { lineup_diagnostics: getConfirmedTeamSheetDiagnostics(lineupData, kickoff) }
        : {})
    };
    const lifecycleState = ["confirmed_start", "confirmed_bench", "confirmed_not_in_squad"].includes(String(result.status))
      ? "team_sheet_confirmed" : "scheduled";
    const saved = await savePage(snapshot, {
      player_status: {
        ...status,
        next_match: result,
        ...(idOf(snapshot.live_fixture) === eventId || (Date.parse(kickoff) <= now && !isFinal(fixture, eventId))
          ? { live_match: result }
          : {}),
        fixture_lifecycle: {
          fixture_id: eventId, kickoff_at: kickoff, state: lifecycleState,
          provider_status: statusOf(fixture), updated_at: checkedAt
        }
      }
    });
    if (saved) await refreshView();
    return { ok: true, action: saved ? "lineup_checked" : "write_conflict", fixture_id: eventId, status: result.status };
  } finally {
    await release(key, failure);
    await release(writerKey);
  }
}
