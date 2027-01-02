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

function latestField(source: Record<string, any>, key: string, fallback: unknown) {
  return Object.prototype.hasOwnProperty.call(source, key) ? source[key] ?? null : fallback ?? null;
}

export function mergeRefreshWrite(payload: any, latest: any, _startedUpdatedAt?: string | null) {
  const latestRow = latest && typeof latest === "object" ? latest as Record<string, any> : null;
  const latestStatus = asObject(latestRow?.player_status);
  const payloadStatus = asObject(payload?.player_status);

  return {
    ...payload,
    live_fixture: latestRow ? latestField(latestRow, "live_fixture", null) : payload?.live_fixture ?? null,
    player_status: {
      ...payloadStatus,
      completed_matches: mergeArchiveRows(latestStatus.completed_matches, payloadStatus.completed_matches),
      excluded_friendly_matches: Array.isArray(latestStatus.excluded_friendly_matches)
        ? latestStatus.excluded_friendly_matches
        : payloadStatus.excluded_friendly_matches,
      live_match: latestRow ? latestField(latestStatus, "live_match", null) : payloadStatus.live_match ?? null,
      post_match_refresh: latestRow ? latestField(latestStatus, "post_match_refresh", null) : payloadStatus.post_match_refresh ?? null,
      fixture_lifecycle: latestRow ? latestField(latestStatus, "fixture_lifecycle", null) : payloadStatus.fixture_lifecycle ?? null
    },
    updated_at: new Date().toISOString()
  };
}
