import { NextResponse } from "next/server";
import { getEventOdds } from "../../../lib/bsd";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const payload = await getEventOdds(214236);
    return NextResponse.json(
      { fixture_id: 214236, payload },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    return NextResponse.json(
      { fixture_id: 214236, error: error instanceof Error ? error.message : "Odds lookup failed." },
      { status: 502, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}
