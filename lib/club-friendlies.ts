export const KNOWN_CLUB_FRIENDLY_IDS = new Set([
  217141, // FC Halifax Town vs Sheffield United, 4 July 2026
  216750, // Chesterfield vs Sheffield United, 11 July 2026
  218932, // Levante UD vs Sheffield United, 17 July 2026
  219228, // Sheffield United vs Huddersfield Town, 21 July 2026
  219351, // Rotherham United vs Sheffield United, 25 July 2026
  219548 // VfL Bochum vs Sheffield United, 1 August 2026
]);

const FRIENDLY_PATTERN = /(?:club\s+)?friend(?:ly|lies)|pre[-\s]?season|exhibition|warm[-\s]?up/i;
const INTERNATIONAL_PATTERN = /international|world cup|copa am[eé]rica|nations league|qualifier|qualification|olympic/i;

function text(value: unknown): string {
  return String(value ?? "").trim();
}

function competitionOf(value: any): string {
  return [
    value?.competition,
    value?.league?.name,
    value?.competition?.name,
    value?.tournament?.name,
    value?.league_name,
    value?.competition_name,
    value?.tournament_name,
    typeof value?.league === "string" ? value.league : "",
    typeof value?.competition === "string" ? value.competition : ""
  ].map(text).find(Boolean) ?? "";
}

function teamName(value: any, side: "home" | "away"): string {
  const team = value?.[side] ?? value?.[`${side}_team`] ?? value?.[`${side}Team`];
  return text(typeof team === "string" ? team : team?.name ?? value?.[`${side}_team_name`] ?? value?.[`${side}_name`]);
}

function fixtureId(value: any): number {
  const id = Number(value?.id ?? value?.event_id);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

export function isInternationalFixture(value: any): boolean {
  const competition = competitionOf(value);
  const home = teamName(value, "home");
  const away = teamName(value, "away");
  const tracked = text(value?.trackedTeam ?? value?.tracked_team_name ?? value?.tracked_team?.name);
  const trackedType = text(value?.tracked_team_type ?? value?.trackedTeamType).toLowerCase();
  if (trackedType === "national") return true;
  if ([home, away, tracked].some((name) => /^chile$/i.test(name))) return true;
  return INTERNATIONAL_PATTERN.test(competition) && !/club\s+friend/i.test(competition);
}

export function isClubFriendlyMatch(value: any): boolean {
  if (!value || isInternationalFixture(value)) return false;
  const id = fixtureId(value);
  if (id && KNOWN_CLUB_FRIENDLY_IDS.has(id)) return true;
  const competition = competitionOf(value);
  if (!competition) return false;
  if (INTERNATIONAL_PATTERN.test(competition)) return false;
  return FRIENDLY_PATTERN.test(competition);
}

export function isClubFriendlyFixture(fixture: any): boolean {
  return isClubFriendlyMatch(fixture);
}

export function clubFriendlyIdFromSlug(slug: string): number {
  const match = String(slug ?? "").match(/-(\d+)$/);
  const id = Number(match?.[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

export function matchesListPath(language: "es-cl" | "en-uk"): string {
  return language === "en-uk" ? "/en-uk/matches" : "/matches";
}
