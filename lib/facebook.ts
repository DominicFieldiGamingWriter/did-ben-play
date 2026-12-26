import { createHash } from "node:crypto";
import { getFixtureKickoff, isFinalFixture } from "./fixture-lifecycle";
import { getEventOddsRows } from "./bsd";
import { getSupabaseAdmin } from "./supabase";
import { buildBenFacebookPost, shouldRetryFailedFacebookPost } from "./facebook-post";

type PublishResult =
  | { status: "published"; postId: string }
  | { status: "already_claimed" | "disabled" | "invalid_fixture" | "ledger_error" | "failed" | "needs_review" | "published_ledger_update_failed"; postId?: string };

function shortError(value: unknown): string {
  const message = value instanceof Error ? value.message : String(value ?? "Unknown error");
  return message.replace(/\s+/g, " ").trim().slice(0, 500);
}

type PublishOptions = { retryFailedOnly?: boolean };

type FailedPostLedgerRow = {
  attempt_count: number;
  token_fingerprint: string | null;
};

export async function publishBenFacebookMatchResult(
  fixture: Record<string, any>,
  playerName: string,
  options: PublishOptions = {}
): Promise<PublishResult> {
  const pageId = process.env.FACEBOOK_PAGE_ID?.trim() ?? "";
  const pageAccessToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN?.trim() ?? "";

  if (!pageId || !pageAccessToken) {
    console.warn("FACEBOOK_AUTO_POST_DISABLED", {
      pageIdConfigured: Boolean(pageId),
      tokenConfigured: Boolean(pageAccessToken)
    });
    return { status: "disabled" };
  }

  const id = Number(fixture?.id ?? fixture?.event_id);
  const kickoff = getFixtureKickoff(fixture);
  if (!Number.isSafeInteger(id) || id <= 0 || !kickoff || !isFinalFixture(fixture, id) || !/^\d+$/.test(pageId)) {
    console.error("FACEBOOK_AUTO_POST_INVALID_FIXTURE_OR_PAGE_ID", {
      fixtureId: fixture?.id ?? fixture?.event_id ?? null,
      hasKickoff: Boolean(kickoff),
      final: isFinalFixture(fixture, id),
      pageIdIsNumeric: /^\d+$/.test(pageId)
    });
    return { status: "invalid_fixture" };
  }

  const supabase = getSupabaseAdmin();
  const tokenFingerprint = createHash("sha256").update(pageAccessToken).digest("hex");
  let previousFailedPost: FailedPostLedgerRow | null = null;

  // Retry a previously failed post only when the configured Page token has
  // changed. This avoids repeated failed Graph API calls on routine refreshes.
  if (options.retryFailedOnly) {
    const { data: existingPost, error: lookupError } = await supabase
      .from("facebook_page_posts")
      .select("status, attempt_count, token_fingerprint")
      .eq("fixture_id", id)
      .eq("kickoff_at", kickoff)
      .maybeSingle();

    if (lookupError) {
      console.error("FACEBOOK_POST_RETRY_LOOKUP_FAILED", {
        fixtureId: id,
        message: shortError(lookupError.message)
      });
      return { status: "ledger_error" };
    }

    if (!existingPost || !shouldRetryFailedFacebookPost(
      existingPost.status,
      existingPost.token_fingerprint,
      tokenFingerprint
    )) {
      return { status: "already_claimed" };
    }

    previousFailedPost = {
      attempt_count: Number(existingPost.attempt_count),
      token_fingerprint: existingPost.token_fingerprint ?? null
    };
  }

  let oddsRows: any[] = [];
  try {
    const oddsPayload = await getEventOddsRows(id, "1x2");
    if (Array.isArray(oddsPayload?.results)) {
      oddsRows = oddsPayload.results;
    } else if (Array.isArray(oddsPayload?.data)) {
      oddsRows = oddsPayload.data;
    } else if (Array.isArray(oddsPayload)) {
      oddsRows = oddsPayload;
    }
  } catch (error) {
    // The result post should still publish if the odds source is unavailable.
    console.error("FACEBOOK_PREMATCH_ODDS_LOOKUP_FAILED", {
      fixtureId: id,
      message: shortError(error)
    });
  }

  const post = buildBenFacebookPost(fixture, oddsRows, playerName);

  if (options.retryFailedOnly) {
    if (!previousFailedPost) {
      return { status: "already_claimed" };
    }

    // The conditional update is the retry claim. Only one concurrent refresh
    // can move this failed row back to pending for the newly configured token.
    const { data: retryClaim, error: retryClaimError } = await supabase
      .from("facebook_page_posts")
      .update({
        page_id: pageId,
        status: "pending",
        message: post.message,
        error_message: null,
        token_fingerprint: tokenFingerprint,
        attempt_count: previousFailedPost.attempt_count + 1,
        updated_at: new Date().toISOString()
      })
      .eq("fixture_id", id)
      .eq("kickoff_at", kickoff)
      .eq("status", "failed")
      .eq("attempt_count", previousFailedPost.attempt_count)
      .select("fixture_id")
      .maybeSingle();

    if (retryClaimError) {
      console.error("FACEBOOK_POST_RETRY_CLAIM_FAILED", {
        fixtureId: id,
        message: shortError(retryClaimError.message)
      });
      return { status: "ledger_error" };
    }

    if (!retryClaim) {
      return { status: "already_claimed" };
    }
  } else {
    // This insert is the initial idempotency claim. The fixture ID + kickoff
    // pair is unique, so concurrent refreshes cannot both reach Facebook.
    const { error: claimError } = await supabase.from("facebook_page_posts").insert({
      fixture_id: id,
      kickoff_at: kickoff,
      page_id: pageId,
      status: "pending",
      message: post.message,
      attempt_count: 1,
      token_fingerprint: tokenFingerprint
    });

    if (claimError) {
      if (claimError.code === "23505") {
        return { status: "already_claimed" };
      }
      console.error("FACEBOOK_POST_LEDGER_INSERT_FAILED", {
        fixtureId: id,
        message: shortError(claimError.message)
      });
      return { status: "ledger_error" };
    }
  }

  const form = new URLSearchParams({
    message: post.message,
    link: post.link,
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
      // A 5xx response may be ambiguous: Meta could have accepted the post
      // before the connection failed. Do not auto-retry it and risk a duplicate.
      const status = response.status >= 500 || response.status === 429 || response.status === 408
        ? "needs_review"
        : "failed";
      const { error: updateError } = await supabase.from("facebook_page_posts").update({
        status,
        error_message: errorMessage,
        updated_at: new Date().toISOString()
      }).eq("fixture_id", id).eq("kickoff_at", kickoff);

      if (updateError) {
        console.error("FACEBOOK_POST_FAILURE_LOG_UPDATE_FAILED", { fixtureId: id, message: shortError(updateError.message) });
      }
      console.error("FACEBOOK_POST_REJECTED", { fixtureId: id, httpStatus: response.status, status, message: errorMessage });
      return { status };
    }

    const { error: updateError } = await supabase.from("facebook_page_posts").update({
      status: "published",
      facebook_post_id: postId,
      error_message: null,
      published_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }).eq("fixture_id", id).eq("kickoff_at", kickoff);

    if (updateError) {
      // The post exists on Facebook. The ledger row remains pending if the
      // database update failed, preventing a later duplicate publication.
      console.error("FACEBOOK_POST_SUCCEEDED_LEDGER_UPDATE_FAILED", {
        fixtureId: id,
        postId,
        message: shortError(updateError.message)
      });
      return { status: "published_ledger_update_failed", postId };
    }

    console.info("FACEBOOK_POST_PUBLISHED", { fixtureId: id, postId });
    return { status: "published", postId };
  } catch (error) {
    const errorMessage = shortError(error);
    const { error: updateError } = await supabase.from("facebook_page_posts").update({
      status: "needs_review",
      error_message: errorMessage,
      updated_at: new Date().toISOString()
    }).eq("fixture_id", id).eq("kickoff_at", kickoff);

    if (updateError) {
      console.error("FACEBOOK_POST_AMBIGUOUS_LOG_UPDATE_FAILED", { fixtureId: id, message: shortError(updateError.message) });
    }

    console.error("FACEBOOK_POST_REQUEST_AMBIGUOUS", { fixtureId: id, message: errorMessage });
    return { status: "needs_review" };
  }
}
