import { NextResponse } from "next/server";
import { BsdApiCircuitOpenError } from "../../../lib/bsd-circuit-breaker";
import { runSeasonMatchArchiveBackfill } from "../../../lib/match-archive";
import { revalidatePath } from "next/cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 60;

function authorized(request: Request) {
  const allowed = [process.env.CRON_SECRET, process.env.SUPABASE_CRON_SECRET].filter(Boolean);
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return allowed.length > 0 && allowed.includes(token);
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runSeasonMatchArchiveBackfill();
    revalidatePath("/matches");
    revalidatePath("/stats");
    revalidatePath("/sitemap.xml");
    revalidatePath("/en-uk/matches");
    revalidatePath("/en-uk/stats");
    return NextResponse.json({
      ok: true,
      archived: result.matches.length,
      processed: result.processed,
      remaining: result.remaining,
      pending_before_batch: result.pending,
      skipped: result.skipped,
      failed: result.failed ?? [],
      failed_sources: result.failedSources ?? [],
      skippedWrite: result.skippedWrite === true,
      reason: result.reason ?? null,
      season_start: result.seasonStart,
      sources: result.sourceCounts,
      build_sha: process.env.VERCEL_GIT_COMMIT_SHA ?? null
    }, {
      headers: { "Cache-Control": "no-store, max-age=0" }
    });
  } catch (error) {
    if (error instanceof BsdApiCircuitOpenError) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: "bsd_rate_limited",
        retry_at: error.retryAt,
        provider_code: error.providerCode,
        build_sha: process.env.VERCEL_GIT_COMMIT_SHA ?? null
      }, {
        headers: { "Cache-Control": "no-store, max-age=0" }
      });
    }
    console.error("Match archive backfill failed:", error);
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : "Backfill failed"
    }, { status: 500 });
  }
}
