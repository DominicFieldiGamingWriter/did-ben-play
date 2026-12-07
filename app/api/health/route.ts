import { getSupabaseAdmin } from "@/lib/supabase";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { data, error } = await getSupabaseAdmin()
      .from("player_page")
      .select("player_name, team_name, updated_at")
      .eq("id", 1)
      .maybeSingle();

    if (error) throw error;
    return Response.json({ ok: true, data }, {
      headers: { "Cache-Control": "no-store, max-age=0" }
    });
  } catch (error) {
    console.error("Ben health endpoint failed:", error);
    return Response.json(
      { ok: false, error: "Health check failed." },
      { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}
