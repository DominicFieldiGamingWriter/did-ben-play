import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

function isAuthorised(request: Request): boolean {
  const accepted = [process.env.CRON_SECRET, process.env.SUPABASE_CRON_SECRET]
    .filter((value): value is string => Boolean(value));
  const auth = request.headers.get("authorization") ?? "";
  const supplied = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  return accepted.length > 0 && accepted.includes(supplied);
}

export async function POST(request: Request) {
  if (!isAuthorised(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const pageId = process.env.FACEBOOK_PAGE_ID?.trim() ?? "";
  const pageAccessToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN?.trim() ?? "";
  if (!/^\d+$/.test(pageId) || !pageAccessToken) {
    return NextResponse.json({ ok: false, error: "Facebook Page credentials are not configured." }, { status: 503 });
  }

  const supabase = getSupabaseAdmin();
  const { data: page, error: pageError } = await supabase
    .from("player_page")
    .select("last_fixture")
    .eq("id", 1)
    .maybeSingle();

  if (pageError || !page?.last_fixture) {
    return NextResponse.json({ ok: false, error: pageError?.message ?? "No saved last fixture." }, { status: 500 });
  }

  const fixture = page.last_fixture as Record<string, any>;
  const fixtureId = Number(fixture.id ?? fixture.event_id);
  const kickoffValue = fixture.kickoff_at ?? fixture.fixture_kickoff ?? fixture.date ??
    fixture.event_date ?? fixture.start_time;
  const kickoffMs = typeof kickoffValue === "string" ? Date.parse(kickoffValue) : NaN;
  const homeScore = fixture.home_score ?? fixture.score?.home ?? fixture.scores?.home ?? fixture.home_team_score;
  const awayScore = fixture.away_score ?? fixture.score?.away ?? fixture.scores?.away ?? fixture.away_team_score;

  if (!Number.isSafeInteger(fixtureId) || fixtureId <= 0 ||
      !Number.isFinite(kickoffMs) || homeScore === null || homeScore === undefined ||
      awayScore === null || awayScore === undefined) {
    return NextResponse.json({ ok: false, error: "The saved last fixture is incomplete." }, { status: 409 });
  }

  const kickoff = new Date(kickoffMs).toISOString();
  const { data: ledger, error: ledgerError } = await supabase
    .from("facebook_page_posts")
    .select("message")
    .eq("fixture_id", fixtureId)
    .eq("kickoff_at", kickoff)
    .maybeSingle();

  if (ledgerError || !ledger?.message) {
    return NextResponse.json({ ok: false, error: ledgerError?.message ?? "No saved Facebook message exists for the latest result." }, { status: 404 });
  }

  const form = new URLSearchParams({
    message: ledger.message,
    link: "https://www.didbenplay.com/",
    access_token: pageAccessToken
  });

  let response: Response;
  try {
    response = await fetch(`https://graph.facebook.com/v27.0/${pageId}/feed`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      signal: AbortSignal.timeout(20_000)
    });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : "Facebook request failed."
    }, { status: 502 });
  }

  let body: any = {};
  try { body = await response.json(); } catch { body = {}; }

  const postId = typeof body?.id === "string" ? body.id : "";
  if (!response.ok || !postId) {
    return NextResponse.json({
      ok: false,
      fixtureId,
      httpStatus: response.status,
      error: body?.error?.error_user_msg ?? body?.error?.message ?? "Facebook did not return a post ID."
    }, { status: 502 });
  }

  // This is an isolated visual test post. Do not overwrite the normal
  // automatic-post ledger: the original Hamza post must remain recorded.
  return NextResponse.json({ ok: true, fixtureId, postId, pageId, link: "https://www.didbenplay.com/" });
}
