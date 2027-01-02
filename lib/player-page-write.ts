function recordTime(record: any): number {
  const parsed = Date.parse(String(record?.archivedAt ?? record?.updated_at ?? ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function mergeArchiveRows(latestMatches: unknown, computedMatches: unknown): any[] {
  const byId = new Map<number, any>();
  for (const record of [...(Array.isArray(latestMatches) ? latestMatches : []), ...(Array.isArray(computedMatches) ? computedMatches : [])]) {
    const id = Number(record?.id);
    if (!Number.isSafeInteger(id) || id <= 0) continue;
    const current = byId.get(id);
    if (!current) {
      byId.set(id, record);
      continue;
    }
    const incomingVersion = Number(record?.appearanceVersion) || 0;
    const currentVersion = Number(current?.appearanceVersion) || 0;
    const preferred = incomingVersion > currentVersion || (incomingVersion === currentVersion && recordTime(record) > recordTime(current))
      ? record
      : current;
    byId.set(id, preferred);
  }
  return [...byId.values()];
}

function asObject(value: unknown): Record<string, any> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
}

function checkedAt(value: any): number {
  const raw = value?.targeted_checked_at ?? value?.lineup_checked_at ?? value?.updated_at ?? value?.last_updated;
  const parsed = typeof raw === "string" ? Date.parse(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

function newerLiveFixture(refreshFixture: any, latestFixture: any): any {
  if (!latestFixture) return refreshFixture ?? null;
  if (!refreshFixture) return latestFixture;
  return checkedAt(latestFixture) > checkedAt(refreshFixture) ? latestFixture : refreshFixture;
}

function newerLiveMatch(refreshMatch: any, latestMatch: any): any {
  if (!latestMatch || typeof latestMatch !== "object") return refreshMatch ?? null;
  if (!refreshMatch || typeof refreshMatch !== "object") return latestMatch;
  return checkedAt(latestMatch) > checkedAt(refreshMatch) ? latestMatch : refreshMatch;
}

export function mergeRefreshWrite(payload: any, latest: any, startedUpdatedAt: string | null | undefined) {
  const latestStatus = asObject(latest?.player_status);
  const payloadStatus = asObject(payload?.player_status);
  const concurrent = Boolean(startedUpdatedAt && latest?.updated_at && latest.updated_at !== startedUpdatedAt);
  const liveFixture = concurrent
    ? newerLiveFixture(payload?.live_fixture, latest?.live_fixture)
    : payload?.live_fixture ?? null;

  return {
    ...payload,
    live_fixture: liveFixture,
    player_status: {
      ...payloadStatus,
      completed_matches: mergeArchiveRows(latestStatus.completed_matches, payloadStatus.completed_matches),
      excluded_friendly_matches: Array.isArray(latestStatus.excluded_friendly_matches)
        ? latestStatus.excluded_friendly_matches
        : payloadStatus.excluded_friendly_matches,
      live_match: concurrent
        ? newerLiveMatch(payloadStatus.live_match, latestStatus.live_match)
        : payloadStatus.live_match ?? null,
      post_match_refresh: concurrent
        ? (latestStatus.post_match_refresh ?? payloadStatus.post_match_refresh ?? null)
        : payloadStatus.post_match_refresh ?? null,
      fixture_lifecycle: concurrent
        ? (latestStatus.fixture_lifecycle ?? payloadStatus.fixture_lifecycle ?? null)
        : payloadStatus.fixture_lifecycle ?? null
    },
    updated_at: new Date().toISOString()
  };
}
