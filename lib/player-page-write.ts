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

function canonical(value: unknown): unknown {
  if (value === undefined) return null;
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>).sort().map((key) => [key, canonical((value as Record<string, unknown>)[key])])
    );
  }
  return value;
}

export function sameField(left: unknown, right: unknown): boolean {
  return JSON.stringify(canonical(left ?? null)) === JSON.stringify(canonical(right ?? null));
}

function fieldValue(source: Record<string, any> | null, key: string): unknown {
  if (!source || !Object.prototype.hasOwnProperty.call(source, key)) return null;
  return source[key] ?? null;
}

function mergeLiveField(original: unknown, intended: unknown, latest: unknown): unknown {
  if (sameField(latest, original)) return intended ?? null;
  return latest ?? null;
}

export function mergeRefreshWrite(payload: any, latest: any, original: any) {
  const originalRow = original && typeof original === "object" ? original as Record<string, any> : null;
  const latestRow = latest && typeof latest === "object" ? latest as Record<string, any> : null;
  const originalStatus = asObject(originalRow?.player_status);
  const latestStatus = asObject(latestRow?.player_status);
  const payloadStatus = asObject(payload?.player_status);

  return {
    ...payload,
    live_fixture: mergeLiveField(
      fieldValue(originalRow, "live_fixture"),
      payload?.live_fixture ?? null,
      latestRow ? fieldValue(latestRow, "live_fixture") : payload?.live_fixture ?? null
    ),
    last_fixture: mergeLiveField(
      fieldValue(originalRow, "last_fixture"),
      payload?.last_fixture ?? null,
      latestRow ? fieldValue(latestRow, "last_fixture") : payload?.last_fixture ?? null
    ),
    next_fixtures: mergeLiveField(
      fieldValue(originalRow, "next_fixtures"),
      payload?.next_fixtures ?? null,
      latestRow && Object.prototype.hasOwnProperty.call(latestRow, "next_fixtures")
        ? fieldValue(latestRow, "next_fixtures")
        : payload?.next_fixtures ?? null
    ),
    player_status: {
      ...payloadStatus,
      completed_matches: mergeArchiveRows(latestStatus.completed_matches, payloadStatus.completed_matches),
      excluded_friendly_matches: Array.isArray(latestStatus.excluded_friendly_matches)
        ? latestStatus.excluded_friendly_matches
        : payloadStatus.excluded_friendly_matches,
      latest_match: mergeLiveField(
        fieldValue(originalStatus, "latest_match"),
        payloadStatus.latest_match ?? null,
        latestRow ? fieldValue(latestStatus, "latest_match") : payloadStatus.latest_match ?? null
      ),
      live_match: mergeLiveField(
        fieldValue(originalStatus, "live_match"),
        payloadStatus.live_match ?? null,
        latestRow ? fieldValue(latestStatus, "live_match") : payloadStatus.live_match ?? null
      ),
      post_match_refresh: mergeLiveField(
        fieldValue(originalStatus, "post_match_refresh"),
        payloadStatus.post_match_refresh ?? null,
        latestRow ? fieldValue(latestStatus, "post_match_refresh") : payloadStatus.post_match_refresh ?? null
      ),
      fixture_lifecycle: mergeLiveField(
        fieldValue(originalStatus, "fixture_lifecycle"),
        payloadStatus.fixture_lifecycle ?? null,
        latestRow ? fieldValue(latestStatus, "fixture_lifecycle") : payloadStatus.fixture_lifecycle ?? null
      ),
      player_odds: mergeLiveField(
        fieldValue(originalStatus, "player_odds"),
        payloadStatus.player_odds ?? null,
        latestRow ? fieldValue(latestStatus, "player_odds") : payloadStatus.player_odds ?? null
      ),
      player_odds_refresh: mergeLiveField(
        fieldValue(originalStatus, "player_odds_refresh"),
        payloadStatus.player_odds_refresh ?? null,
        latestRow ? fieldValue(latestStatus, "player_odds_refresh") : payloadStatus.player_odds_refresh ?? null
      )
    },
    updated_at: new Date().toISOString()
  };
}
