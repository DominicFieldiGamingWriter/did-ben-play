export type SharedLiveFixtureRecord = {
  fixture_id: number;
  kickoff_at: string;
  lifecycle_state: "requested" | "live" | "awaiting_final" | "finished" | "cancelled";
  provider_status: string | null;
  snapshot: any;
  checked_at: string | null;
  updated_at: string;
  last_error: string | null;
};

const SHARED_URL = "https://www.didhamzaplay.com/api/admin/shared-live-fixtures";

function secret(): string {
  const value = process.env.SHARED_LIVE_FIXTURE_SECRET;
  if (!value) throw new Error("SHARED_LIVE_FIXTURE_SECRET is not configured.");
  return value;
}

export async function registerSharedLiveFixtures(fixtures: any[]): Promise<void> {
  const now = Date.now();
  const unique = new Map<string, { id: number; date: string }>();
  for (const fixture of Array.isArray(fixtures) ? fixtures : []) {
    if (!fixture || fixture.fixture_source === "fotmob") continue;
    const id = Number(fixture.id ?? fixture.event_id);
    const rawDate = fixture.time?.kickoff_at ?? fixture.time?.start_time ?? fixture.kickoff_at ??
      fixture.kickoff ?? fixture.event_date ?? fixture.date ?? fixture.start_time;
    if (!Number.isSafeInteger(id) || id <= 0 || typeof rawDate !== "string") continue;
    const timestamp = Date.parse(rawDate);
    if (!Number.isFinite(timestamp) || timestamp < now - 6 * 60 * 60 * 1000 || timestamp > now + 30 * 24 * 60 * 60 * 1000) continue;
    unique.set(id + "|" + new Date(timestamp).toISOString(), { id, date: new Date(timestamp).toISOString() });
  }
  if (!unique.size) return;
  const response = await fetch(SHARED_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret()}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      site: "ben",
      fixtures: Array.from(unique.values()).map(value => ({ fixture_id: value.id, kickoff_at: value.date }))
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error(`Shared fixture registration returned HTTP ${response.status}.`);
}

export async function getSharedLiveFixture(
  fixtureId: number,
  kickoffAt?: string | null
): Promise<SharedLiveFixtureRecord | null> {
  if (!Number.isSafeInteger(fixtureId) || fixtureId <= 0) return null;
  const url = new URL(SHARED_URL);
  url.searchParams.set("fixture_id", String(fixtureId));
  if (kickoffAt) url.searchParams.set("kickoff_at", new Date(kickoffAt).toISOString());
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${secret()}` },
    cache: "no-store",
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error(`Shared fixture read returned HTTP ${response.status}.`);
  const payload = await response.json();
  return payload?.ok && payload?.record ? payload.record as SharedLiveFixtureRecord : null;
}
