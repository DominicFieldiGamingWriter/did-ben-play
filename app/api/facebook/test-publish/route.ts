import { timingSafeEqual } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase";
import { publishBenFacebookMatchResult } from "@/lib/facebook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(request: Request): boolean {
  const expected = process.env.FACEBOOK_TEST_PUBLISH_SECRET?.trim() ?? "";
  const supplied = request.headers.get("authorization")?.match(/^Bearer\\s+(.+)$/i)?.[1]?.trim() ?? "";
  if (!expected || !supplied) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("player_page")
    .select("player_name,last_fixture")
    .eq("id", 1)
    .maybeSingle();

  if (error || !data?.last_fixture) {
    return Response.json({ ok: false, error: error?.message ?? "No saved last fixture." }, { status: 500 });
  }

  const fixture = data.last_fixture as Record<string, any>;
  // This temporary route is intentionally restricted to the one sample match.
  if (Number(fixture.id ?? fixture.event_id) !== 214236) {
    return Response.json({ ok: false, error: "The saved latest result is not the approved sample fixture." }, { status: 409 });
  }

  const result = await publishBenFacebookMatchResult(
    fixture,
    data.player_name || "Ben Brereton Díaz",
    { retryFailedOnly: false }
  );

  return Response.json({ ok: result.status === "published", fixtureId: 214236, result });
}
