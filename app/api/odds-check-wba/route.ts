import { NextResponse } from "next/server";
import { getEventOdds } from "../../../lib/bsd";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const summary = await getEventOdds(214236);
    const apiKey = process.env.BSD_API_KEY;
    if (!apiKey) throw new Error("BSD_API_KEY is not configured.");

    const feedResponse = await fetch(
      "https://sports.bzzoiro.com/api/v2/odds/?event_id=214236",
      { headers: { Authorization: `Token ${apiKey}`, Accept: "application/json" }, cache: "no-store" }
    );
    const feedText = await feedResponse.text();
    let feed: any;
    try { feed = JSON.parse(feedText); } catch { feed = { raw: feedText.slice(0, 1000) }; }

    return NextResponse.json(
      { fixture_id: 214236, summary, feed_http_status: feedResponse.status, feed },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    return NextResponse.json(
      { fixture_id: 214236, error: error instanceof Error ? error.message : "Odds lookup failed." },
      { status: 502, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}
