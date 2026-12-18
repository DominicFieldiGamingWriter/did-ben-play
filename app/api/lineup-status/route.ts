import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "../../../lib/supabase";
import { hasVerifiedConfirmedTeamSheet } from "../../../lib/confirmed-starting-xi";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const DEFINITIVE_STATUSES = new Set([
  "confirmed_start",
  "confirmed_bench",
  "confirmed_not_in_squad"
]);

function pendingStatus(eventId: number, reason: string, savedStatus?: any) {
  return {
    status: "lineup_pending",
    type: "lineup_pending",
    phase: "team_news",
    tone: "warning",
    label: "Waiting for official team sheet",
    pillLabel: "Awaiting lineup",
    reason,
    lineup_fixture_id: eventId,
    lineup_checked_at: savedStatus?.lineup_checked_at ?? null,
    fixture_kickoff: savedStatus?.fixture_kickoff ?? null
  };
}

export async function GET(request: Request) {
  const eventId = Number(new URL(request.url).searchParams.get("event_id"));
  if (!Number.isSafeInteger(eventId) || eventId <= 0) {
    return NextResponse.json({ ok: false, error: "Invalid event id." }, { status: 400 });
  }

  try {
    const { data, error } = await getSupabaseAdmin()
      .from("player_page")
      .select("player_status")
      .eq("id", 1)
      .maybeSingle();

    if (error) throw error;

    const status = data?.player_status?.next_match;
    if (!status || Number(status.lineup_fixture_id) !== eventId) {
      return NextResponse.json({
        ok: true,
        status: pendingStatus(eventId, "The official lineup has not been checked yet.")
      }, { headers: { "Cache-Control": "no-store, max-age=0" } });
    }

    const statusType = String(status.status ?? status.type ?? "");
    if (DEFINITIVE_STATUSES.has(statusType) &&
        !hasVerifiedConfirmedTeamSheet(status.lineup_data, status.fixture_kickoff)) {
      return NextResponse.json({
        ok: true,
        status: pendingStatus(
          eventId,
          "BSD marked the lineup confirmed, but the team sheet failed completeness or freshness checks. Waiting for a complete official team sheet.",
          status
        )
      }, { headers: { "Cache-Control": "no-store, max-age=0" } });
    }

    return NextResponse.json({ ok: true, status }, {
      headers: { "Cache-Control": "no-store, max-age=0" }
    });
  } catch (error) {
    console.error("Lineup status read failed:", error);
    return NextResponse.json({
      ok: false,
      error: "Could not retrieve stored team-sheet status."
    }, { status: 500 });
  }
}
