import { unstable_cache } from "next/cache";
import { getSupabaseAdmin } from "./supabase";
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
  return snapshot ? recordsFromSnapshot(snapshot) : [];
}

export async function getBenMatch(slug: string): Promise<MatchRecord | null> {
  return findMatchBySlug(await getBenMatches(), slug);
}

export async function getBenSeasonStats() {
  const matches = seasonRecords(await getBenMatches());
  return { matches, stats: summariseSeason(matches) };
}
