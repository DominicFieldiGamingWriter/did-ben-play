const PROXY_URL = "https://www.didhamzaplay.com/api/troy-match-data";

type ProxyResult = {
  ok: boolean;
  odds?: any;
  oddsRows?: any;
  rating?: number | null;
  league?: any;
  error?: string;
};

async function fetchTroyMatchData(params: Record<string, number>): Promise<ProxyResult | null> {
  const token = process.env.TROY_DATA_PROXY_TOKEN;
  if (!token) {
    console.error("TROY_DATA_PROXY_TOKEN is not configured.");
    return null;
  }

  const url = new URL(PROXY_URL);
  for (const [key, value] of Object.entries(params)) {
    if (Number.isSafeInteger(value) && value > 0) url.searchParams.set(key, String(value));
  }

  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      next: { revalidate: 60 }
    });
    if (!response.ok) {
      console.error("Troy match-data proxy returned HTTP", response.status);
      return null;
    }
    const payload = await response.json() as ProxyResult;
    return payload?.ok ? payload : null;
  } catch (error) {
    console.error("Troy match-data proxy request failed:", error);
    return null;
  }
}

export async function getEventOdds(eventId: number): Promise<any> {
  const data = await fetchTroyMatchData({ event_id: eventId });
  return data?.odds ?? null;
}

export async function getEventOddsRows(eventId: number): Promise<any> {
  const data = await fetchTroyMatchData({ event_id: eventId, include_odds_rows: 1 });
  return data?.oddsRows ?? null;
}

export async function getEventPlayerRating(eventId: number, playerId: number): Promise<number | null> {
  const data = await fetchTroyMatchData({ event_id: eventId, player_id: playerId });
  return typeof data?.rating === "number" ? data.rating : null;
}

export async function getLeagueById(leagueId: number): Promise<any> {
  const data = await fetchTroyMatchData({ league_id: leagueId });
  return data?.league ?? null;
}
