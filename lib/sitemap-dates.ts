import type { MatchRecord } from "./match-record";

export const HUB_CONTENT_UPDATED_AT = {
  faq: "2026-12-29T16:17:55.000Z",
  about: "2026-12-29T16:17:55.000Z",
  privacy: "2026-12-29T16:17:55.000Z"
} as const;

export function parseTimestamp(value: unknown): Date | null {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value;
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed) : null;
}

export function latestTimestamp(values: unknown[]): Date | null {
  let latest: Date | null = null;
  for (const value of values) {
    const parsed = parseTimestamp(value);
    if (!parsed) continue;
    if (!latest || parsed.getTime() > latest.getTime()) latest = parsed;
  }
  return latest;
}

export function snapshotUpdatedAt(snapshot: any): Date | null {
  return latestTimestamp([
    snapshot?.updated_at,
    snapshot?.last_full_refresh_at,
    snapshot?.last_fixture_discovery_at
  ]);
}

export function matchLastModified(
  match: MatchRecord,
  options: { snapshotUpdatedAt?: Date | null; isLatest?: boolean } = {}
): Date | null {
  const kickoff = parseTimestamp(match.kickoff);
  if (options.isLatest) {
    return latestTimestamp([kickoff, options.snapshotUpdatedAt]);
  }
  return kickoff;
}

export function hubLastModified(
  page: "home" | "matches" | "stats" | "faq" | "about" | "privacy",
  options: { latestMatch?: MatchRecord | null; snapshotUpdatedAt?: Date | null } = {}
): Date | null {
  if (page === "faq" || page === "about" || page === "privacy") {
    return parseTimestamp(HUB_CONTENT_UPDATED_AT[page]);
  }
  return latestTimestamp([
    options.snapshotUpdatedAt,
    options.latestMatch ? matchLastModified(options.latestMatch, { isLatest: true, snapshotUpdatedAt: options.snapshotUpdatedAt }) : null
  ]);
}
