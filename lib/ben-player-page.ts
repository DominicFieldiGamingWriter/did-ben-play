import { unstable_cache } from "next/cache";
import { latestPlayedFromPlayerPage } from "./ben-latest-status";
import { getSupabaseAdmin } from "./supabase";

export { latestPlayedFromPlayerPage };

export const getCachedPlayerPage = unstable_cache(
  async () => {
    const { data, error } =
      await getSupabaseAdmin()
        .from("player_page")
        .select("*")
        .eq("id", 1)
        .maybeSingle();

    if (error) {
      throw error;
    }

    return data;
  },
  ["ben-player-page"],
  {
    revalidate: 60,
    tags: ["ben-player-page"]
  }
);

export async function getBenLatestPlayed(): Promise<boolean | null> {
  try {
    const data = await getCachedPlayerPage();
    if (!data) return null;
    return latestPlayedFromPlayerPage(data);
  } catch (error) {
    console.error("Ben latest status lookup failed:", error);
    return null;
  }
}
