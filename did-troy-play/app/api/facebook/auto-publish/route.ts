import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const TROY_SITE_LINK = "https://www.didtroyplay.com/";

function shortError(value: unknown): string {
  const message = value instanceof Error ? value.message : String(value ?? "Unknown error");
  return message.replace(/\s+/g, " ").trim().slice(0, 500);
}

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" }
  });
}

export async function POST(request: Request) {
  const expectedSecret = process.env.TROY_FACEBOOK_PUBLISH_SECRET?.trim() ?? "";
  const authorization = request.headers.get("authorization") ?? "";
  if (!expectedSecret || authorization !== `Bearer ${expectedSecret}`) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  const pageId = process.env.FACEBOOK_PAGE_ID?.trim() ?? "";
  const pageAccessToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN?.trim() ?? "";
  if (!/^\d+$/.test(pageId) || !pageAccessToken) {
    return json({
      ok: false,
      status: "disabled",
      error: "Troy Facebook Page credentials are not configured."
    }, 503);
  }

  const tokenFingerprint = createHash("sha256").update(pageAccessToken).digest("hex");
  const base = { page_id: pageId, token_fingerprint: tokenFingerprint };

  let payload: Record<string, any>;
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, error: "Request body must be valid JSON." }, 400);
  }

  if (payload?.action === "fingerprint") {
    return json({ ok: true, ...base });
  }

  if (payload?.action !== "publish") {
    return json({ ok: false, error: "Unsupported action." }, 400);
  }

  const fixtureId = Number(payload.fixture_id);
  const kickoffAt = typeof payload.kickoff_at === "string" ? payload.kickoff_at : "";
  const message = typeof payload.message === "string" ? payload.message.trim() : "";
  const link = typeof payload.link === "string" ? payload.link : "";

  if (!Number.isSafeInteger(fixtureId) || fixtureId <= 0 ||
      !kickoffAt || !Number.isFinite(Date.parse(kickoffAt)) ||
      !message || message.length > 2000 || link !== TROY_SITE_LINK) {
    return json({ ok: false, error: "Invalid fixture or post payload." }, 400);
  }

  const form = new URLSearchParams({
    message,
    link,
    access_token: pageAccessToken
  });

  try {
    const response = await fetch(`https://graph.facebook.com/v27.0/${pageId}/feed`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      signal: AbortSignal.timeout(20_000)
    });

    let body: any = {};
    try {
      body = await response.json();
    } catch {
      body = {};
    }

    const postId = typeof body?.id === "string" ? body.id : "";
    if (!response.ok || !postId) {
      const errorMessage = shortError(
        body?.error?.error_user_msg ??
        body?.error?.message ??
        `Facebook Graph API returned HTTP ${response.status} without a post ID.`
      );
      const status = response.status >= 500 || response.status === 429 || response.status === 408
        ? "needs_review"
        : "failed";
      console.error("TROY_FACEBOOK_GRAPH_API_REJECTED", {
        fixtureId,
        httpStatus: response.status,
        status,
        message: errorMessage
      });
      return json({ ok: false, status, error_message: errorMessage, ...base });
    }

    console.info("TROY_FACEBOOK_POST_ACCEPTED", { fixtureId, postId });
    return json({ ok: true, post_id: postId, ...base });
  } catch (error) {
    const errorMessage = shortError(error);
    console.error("TROY_FACEBOOK_GRAPH_API_AMBIGUOUS", { fixtureId, message: errorMessage });
    return json({ ok: false, status: "needs_review", error_message: errorMessage, ...base });
  }
}
