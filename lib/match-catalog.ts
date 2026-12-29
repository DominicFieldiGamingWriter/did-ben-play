import { unstable_cache } from "next/cache";
import { getSupabaseAdmin } from "./supabase";
import { clubFriendlyIdFromSlug, isClubFriendlyMatch, KNOWN_CLUB_FRIENDLY_IDS } from "./club-friendlies";
import {
  findMatchBySlug,
  recordsFromSnapshot,
  seasonRecords,
  summariseSeason,
  type MatchRecord
} from "./match-record";

const getCachedPlayerPage = unstable_cache(
  async () => {
    const { data, error } = await getSupabaseAdmin()
      .from("player_page")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    if (error) throw error;
    return data;
  },
  ["ben-player-page"],
  { revalidate: 60, tags: ["ben-player-page"] }
);

export async function getBenSnapshot(): Promise<any | null> {
  try {
    return await getCachedPlayerPage();
  } catch (error) {
    console.error("Ben match catalog lookup failed:", error);
    return null;
  }
}

export async function getBenMatches(): Promise<MatchRecord[]> {
  const snapshot = await getBenSnapshot();
  return snapshot ? recordsFromSnapshot(snapshot).filter((record) => !isClubFriendlyMatch(record)) : [];
}

export async function getBenMatch(slug: string): Promise<MatchRecord | null> {
  return findMatchBySlug(await getBenMatches(), slug);
}

export async function isExcludedClubFriendlySlug(slug: string): Promise<boolean> {
  const decoded = decodeURIComponent(slug);
  const id = clubFriendlyIdFromSlug(decoded) || Number(decoded);
  if (KNOWN_CLUB_FRIENDLY_IDS.has(id)) return true;

  const snapshot = await getBenSnapshot();
  const archived = Array.isArray(snapshot?.player_status?.completed_matches)
    ? snapshot.player_status.completed_matches
    : [];
  const excluded = Array.isArray(snapshot?.player_status?.excluded_friendly_matches)
    ? snapshot.player_status.excluded_friendly_matches
    : [];

  return [...archived, ...excluded].some((item: any) => {
    const itemSlug = String(item?.slug ?? "");
    const itemId = Number(item?.id);
    const sameMatch = (itemSlug && itemSlug === decoded) || (id > 0 && itemId === id);
    return sameMatch && (isClubFriendlyMatch(item) || KNOWN_CLUB_FRIENDLY_IDS.has(itemId));
  });
}

export async function getBenSeasonStats() {
  const matches = seasonRecords(await getBenMatches());
  return { matches, stats: summariseSeason(matches) };
}
