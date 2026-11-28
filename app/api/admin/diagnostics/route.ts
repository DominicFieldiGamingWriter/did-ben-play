import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "../../../../lib/supabase";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
function authorised(request: Request) {
  const allowed = [process.env.CRON_SECRET, process.env.SUPABASE_CRON_SECRET].filter(Boolean);
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return allowed.length > 0 && allowed.includes(token);
}
function obj(value: any): any { return value && typeof value === "object" && !Array.isArray(value) ? value : {}; }
function ageSeconds(value: any, now: number): number | null {
  const timestamp = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? Math.max(0, Math.floor((now - timestamp) / 1000)) : null;
}
function score(value: any, side: "home" | "away") {
  const raw = value?.[side + "_score"] ?? value?.score?.[side] ?? value?.scores?.[side] ?? null;
  return raw === null || raw === undefined || raw === "" ? null : Number(raw);
}
async function loadTelemetry() {
  const secret = process.env.BSD_USAGE_INGEST_SECRET ?? "";
  if (!secret) return { available: false, error: "Telemetry bridge secret is not configured." };
  try {
    const response = await fetch("https://www.didhamzaplay.com/api/admin/bsd-usage-diagnostics?site=ben", {
      headers: { Authorization: `Bearer ${secret}` }, cache: "no-store", signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) return { available: false, error: `Central telemetry returned HTTP ${response.status}.` };
    const data = await response.json();
    return data?.ok ? { available: true, ...data.telemetry } : { available: false, error: "Central telemetry rejected the request." };
  } catch (error) {
    return { available: false, error: error instanceof Error ? error.message : "Telemetry request failed." };
  }
}
export async function GET(request: Request) {
  if (!authorised(request)) return NextResponse.json({ ok: false, error: "Unauthorized" }, {
    status: 401, headers: { "Cache-Control": "no-store, max-age=0" }
  });
  const admin = getSupabaseAdmin();
  const [pageResult, locksResult, breakerResult] = await Promise.all([
    admin.from("player_page").select("id,player_name,team_name,updated_at,last_full_refresh_at,last_fixture_discovery_at,live_fixture,last_fixture,player_status").eq("id", 1).maybeSingle(),
    admin.from("bsd_worker_locks").select("job_key,lease_until,last_started_at,last_completed_at,last_error,updated_at").order("updated_at", { ascending: false }).limit(30),
    admin.from("bsd_api_circuit_breaker").select("blocked_until,last_triggered_at,http_status,provider_code,reason,updated_at").eq("id", 1).maybeSingle()
  ]);
  const errors = [
    pageResult.error ? "player_page: " + pageResult.error.message : null,
    locksResult.error ? "worker_locks: " + locksResult.error.message : null,
    breakerResult.error ? "circuit_breaker: " + breakerResult.error.message : null
  ].filter(Boolean);
  if (!pageResult.data) return NextResponse.json({ ok: false, errors: errors.length ? errors : ["Player page row was not found."] }, {
    status: 503, headers: { "Cache-Control": "no-store, max-age=0" }
  });
  const now = Date.now(), page: any = pageResult.data, status = obj(page.player_status), live = obj(page.live_fixture);
  const last = obj(page.last_fixture), monitor = obj(status.post_match_refresh), lifecycle = obj(status.fixture_lifecycle);
  const next = obj(status.next_match), latest = obj(status.latest_match), appearance = obj(latest.appearance);
  const livePlayer = obj(live.player_status), breaker: any = breakerResult.data;
  const blockedUntil = typeof breaker?.blocked_until === "string" ? breaker.blocked_until : null;
  const blockedMs = blockedUntil ? Date.parse(blockedUntil) : NaN;
  const workers = (locksResult.data ?? []).map((lock: any) => {
    const leaseMs = typeof lock.lease_until === "string" ? Date.parse(lock.lease_until) : NaN;
    return { job_key: lock.job_key, is_running: Number.isFinite(leaseMs) && leaseMs > now,
      lease_until: lock.lease_until, last_started_at: lock.last_started_at, last_completed_at: lock.last_completed_at,
      last_error: lock.last_error, updated_at: lock.updated_at };
  });
  const warnings: string[] = [];
  const scheduler = workers.find((w: any) => w.job_key === "main-scheduler");
  const schedulerAge = ageSeconds(scheduler?.last_completed_at, now);
  const liveAge = ageSeconds(live.targeted_checked_at, now);
  const monitorOverdue = ageSeconds(monitor.next_check_at, now);
  if (scheduler && !scheduler.is_running && schedulerAge !== null && schedulerAge > 900) warnings.push("Main scheduler has not completed a run in more than 15 minutes.");
  if (live.id && liveAge !== null && liveAge > 1200) warnings.push("Live fixture data has not been refreshed in more than 20 minutes.");
  if (monitor.active === true && monitorOverdue !== null && monitorOverdue > 300) warnings.push("Post-match monitor is overdue for its next check.");
  if (Number.isFinite(blockedMs) && blockedMs > now) warnings.push("BSD API circuit breaker is currently open.");
  const telemetry = await loadTelemetry();
  if (!telemetry.available) warnings.push("BSD usage telemetry is unavailable.");
  return NextResponse.json({
    ok: errors.length === 0, site: "ben", checked_at: new Date(now).toISOString(),
    build_sha: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
    player_page: { player_name: page.player_name, team_name: page.team_name, updated_at: page.updated_at,
      last_full_refresh_at: page.last_full_refresh_at, last_fixture_discovery_at: page.last_fixture_discovery_at,
      freshness_seconds: { page: ageSeconds(page.updated_at, now), full_refresh: ageSeconds(page.last_full_refresh_at, now),
        fixture_discovery: ageSeconds(page.last_fixture_discovery_at, now) } },
    live_fixture: live.id ? { fixture_id: Number(live.id), kickoff_at: live.date ?? live.time?.kickoff_at ?? live.kickoff_at ?? null,
      provider_status: live.status ?? live.time?.status ?? null, current_minute: live.current_minute ?? live.time?.minute ?? null,
      home_score: score(live,"home"), away_score: score(live,"away"), targeted_checked_at: live.targeted_checked_at ?? null,
      player_stats_checked_at: live.player_stats_checked_at ?? null,
      player_current_status: livePlayer.current_status ?? livePlayer.status ?? null } : null,
    latest_match: { fixture_id: Number(last.id ?? last.event_id) || null, kickoff_at: last.date ?? last.time?.kickoff_at ?? last.kickoff_at ?? null,
      provider_status: last.status ?? last.time?.status ?? null, home_score: score(last,"home"), away_score: score(last,"away"),
      player_result: latest.type ?? latest.status ?? null, played: typeof latest.played === "boolean" ? latest.played : null,
      appearance_minutes: appearance.minutes === null || appearance.minutes === undefined || appearance.minutes === "" || !Number.isFinite(Number(appearance.minutes)) ? null : Number(appearance.minutes),
      appearance_summary: appearance.summary ?? null },
    lineup: { status: next.status ?? next.type ?? null, fixture_id: Number(next.lineup_fixture_id) || null,
      fixture_kickoff: next.fixture_kickoff ?? null, label: next.label ?? null },
    fixture_lifecycle: { state: lifecycle.state ?? null, fixture_id: Number(lifecycle.fixture_id) || null,
      kickoff_at: lifecycle.kickoff_at ?? null, provider_status: lifecycle.provider_status ?? null, updated_at: lifecycle.updated_at ?? null },
    post_match_monitor: { active: monitor.active === true, completed: monitor.completed === true, cancelled: monitor.cancelled === true,
      fixture_id: Number(monitor.fixture_id) || null, kickoff_at: monitor.kickoff_at ?? null,
      attempts: Number(monitor.attempts ?? 0), awaiting_final_attempts: Number(monitor.awaiting_final_attempts ?? 0),
      started_at: monitor.started_at ?? null, last_checked_at: monitor.last_checked_at ?? null, next_check_at: monitor.next_check_at ?? null,
      completed_at: monitor.completed_at ?? null, last_error: monitor.last_error ?? null, lifecycle_state: monitor.lifecycle_state ?? null },
    workers,
    bsd_api_circuit_breaker: { is_open: Number.isFinite(blockedMs) && blockedMs > now, blocked_until: blockedUntil,
      last_triggered_at: breaker?.last_triggered_at ?? null, http_status: breaker?.http_status ?? null,
      provider_code: breaker?.provider_code ?? null, reason: breaker?.reason ?? null, updated_at: breaker?.updated_at ?? null },
    telemetry, errors, warnings
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
