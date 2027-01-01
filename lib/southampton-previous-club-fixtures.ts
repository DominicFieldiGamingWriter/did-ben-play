const BEN_PLAYER_ID = 6230;
const SOUTHAMPTON_TEAM_NAME = "Southampton";

export const BEN_PREVIOUS_CLUB_NAME = SOUTHAMPTON_TEAM_NAME;
export const BEN_SHEFFIELD_LOAN_ISO = "2026-08-28T00:00:00.000Z";

type VerifiedAppearance = {
  played: boolean;
  started: boolean;
  minutes: number;
  type: "started" | "substitute" | "not_selected";
  summary: string;
};

type VerifiedIncident = {
  type: string;
  minute: number | null;
  is_home: boolean | null;
  player?: { id?: number; name: string };
  assist?: { name: string } | null;
  player_in?: { id?: number; name: string };
  player_out?: { id?: number; name: string };
};

export type VerifiedPreviousClubFixture = {
  id: number;
  date: string;
  event_date: string;
  kickoff_at: string;
  home: { id: number; name: string };
  away: { id: number; name: string };
  home_team: { id: number; name: string };
  away_team: { id: number; name: string };
  home_score: number;
  away_score: number;
  status: "finished";
  league_name: string;
  competition: string;
  tracked_team_id: number;
  tracked_team_name: string;
  tracked_team_type: "club";
  fixture_source: "verified_southampton_previous_club_fallback";
  source_url: string;
  is_fallback_fixture: true;
  incidents: VerifiedIncident[];
  player_status: {
    played: boolean;
    type: VerifiedAppearance["type"];
    appearance: {
      started: boolean;
      minutes: number;
      summary: string;
    };
  };
};

function team(name: string) {
  return { id: 0, name };
}

function finishedFixture(options: {
  id: number;
  kickoffAt: string;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  competition: string;
  sourceUrl: string;
  appearance: VerifiedAppearance;
  incidents: VerifiedIncident[];
}): VerifiedPreviousClubFixture {
  const home = team(options.home);
  const away = team(options.away);
  return {
    id: options.id,
    date: options.kickoffAt,
    event_date: options.kickoffAt,
    kickoff_at: options.kickoffAt,
    home,
    away,
    home_team: home,
    away_team: away,
    home_score: options.homeScore,
    away_score: options.awayScore,
    status: "finished",
    league_name: options.competition,
    competition: options.competition,
    tracked_team_id: 0,
    tracked_team_name: SOUTHAMPTON_TEAM_NAME,
    tracked_team_type: "club",
    fixture_source: "verified_southampton_previous_club_fallback",
    source_url: options.sourceUrl,
    is_fallback_fixture: true,
    incidents: options.incidents,
    player_status: {
      played: options.appearance.played,
      type: options.appearance.type,
      appearance: {
        started: options.appearance.started,
        minutes: options.appearance.minutes,
        summary: options.appearance.summary
      }
    }
  };
}

// BSD is the primary source for Southampton's 2026/27 competitive fixtures.
// These verified rows are used only when the feed has not returned the same match.
const VERIFIED_FINISHED_FIXTURES: VerifiedPreviousClubFixture[] = [
  finishedFixture({
    id: 4926016,
    kickoffAt: "2026-08-08T16:30:00.000Z",
    home: "Colchester United",
    away: "Southampton",
    homeScore: 0,
    awayScore: 2,
    competition: "Carabao Cup",
    sourceUrl: "https://www.transfermarkt.com/spielbericht/index/spielbericht/4926016",
    appearance: {
      played: true,
      started: true,
      minutes: 62,
      type: "started",
      summary: "Started · 62 mins"
    },
    incidents: [
      { type: "substitution", minute: 62, is_home: false, player_in: { name: "Cyle Larin" }, player_out: { id: BEN_PLAYER_ID, name: "Ben Brereton Díaz" } },
      { type: "goal", minute: 72, is_home: false, player: { name: "Cyle Larin" }, assist: { name: "Ryan Manning" } },
      { type: "goal", minute: 90, is_home: false, player: { name: "Romeo Akachukwu" }, assist: { name: "Finn Azaz" } }
    ]
  }),
  finishedFixture({
    id: 4911101,
    kickoffAt: "2026-08-16T12:30:00.000Z",
    home: "Watford",
    away: "Southampton",
    homeScore: 2,
    awayScore: 1,
    competition: "Championship",
    sourceUrl: "https://www.transfermarkt.com/spielbericht/index/spielbericht/4911101",
    appearance: {
      played: true,
      started: false,
      minutes: 1,
      type: "substitute",
      summary: "Came off the bench · 1 min"
    },
    incidents: [
      { type: "goal", minute: 12, is_home: true, player: { name: "Iker Bravo" } },
      { type: "goal", minute: 29, is_home: true, player: { name: "Amin Nabizada" } },
      { type: "goal", minute: 56, is_home: false, player: { name: "Cyle Larin" }, assist: { name: "Cameron Bragg" } },
      { type: "substitution", minute: 89, is_home: false, player_in: { id: BEN_PLAYER_ID, name: "Ben Brereton Díaz" }, player_out: { name: "Kuryu Matsuki" } }
    ]
  }),
  finishedFixture({
    id: 4911086,
    kickoffAt: "2026-08-22T14:00:00.000Z",
    home: "Southampton",
    away: "Stoke City",
    homeScore: 3,
    awayScore: 1,
    competition: "Championship",
    sourceUrl: "https://www.transfermarkt.com/spielbericht/index/spielbericht/4911086",
    appearance: {
      played: false,
      started: false,
      minutes: 0,
      type: "not_selected",
      summary: "Not in the squad"
    },
    incidents: [
      { type: "goal", minute: 6, is_home: true, player: { name: "Cyle Larin" }, assist: { name: "Flynn Downes" } },
      { type: "goal", minute: 26, is_home: false, player: { name: "Ethan Galbraith" }, assist: { name: "Sam Gallagher" } },
      { type: "goal", minute: 89, is_home: true, player: { name: "Divin Mubama" }, assist: { name: "Finn Azaz" } },
      { type: "goal", minute: 90, is_home: true, player: { name: "Ryan Manning" } }
    ]
  }),
  finishedFixture({
    id: 5016487,
    kickoffAt: "2026-08-25T18:45:00.000Z",
    home: "Southampton",
    away: "West Ham United",
    homeScore: 1,
    awayScore: 4,
    competition: "Carabao Cup",
    sourceUrl: "https://www.transfermarkt.com/spielbericht/index/spielbericht/5016487",
    appearance: {
      played: false,
      started: false,
      minutes: 0,
      type: "not_selected",
      summary: "Not in the squad"
    },
    incidents: [
      { type: "goal", minute: 10, is_home: true, player: { name: "Léo Scienza" } },
      { type: "goal", minute: 41, is_home: false, player: { name: "Joshua Ajala" }, assist: { name: "Lewis Orford" } },
      { type: "goal", minute: 53, is_home: false, player: { name: "Joshua Ajala" } },
      { type: "goal", minute: 75, is_home: false, player: { name: "Taty Castellanos" }, assist: { name: "Joël Veltman" } },
      { type: "goal", minute: 84, is_home: false, player: { name: "Jarrod Bowen" }, assist: { name: "Lewis Orford" } }
    ]
  })
];

function normaliseTeamName(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function fixtureTeamName(fixture: any, side: "home" | "away"): string {
  const teamValue = fixture?.[side] ?? fixture?.[`${side}_team`] ?? fixture?.[`${side}Team`];
  if (typeof teamValue === "string") return teamValue;
  return String(teamValue?.name ?? fixture?.[`${side}_team_name`] ?? fixture?.[`${side}_name`] ?? "");
}

function fixtureKickoffMs(fixture: any): number {
  const value = fixture?.kickoff_at ?? fixture?.event_date ?? fixture?.date ?? fixture?.kickoff ?? fixture?.kickoffAt;
  const timestamp = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? timestamp : 0;
}

export function previousClubFixtureMatchKey(fixture: any): string {
  const home = normaliseTeamName(fixtureTeamName(fixture, "home"));
  const away = normaliseTeamName(fixtureTeamName(fixture, "away"));
  const day = fixtureKickoffMs(fixture) > 0
    ? new Date(fixtureKickoffMs(fixture)).toISOString().slice(0, 10)
    : "";
  if (!home || !away || !day) return "";
  return `${day}|${[home, away].sort().join("|")}`;
}

export const VERIFIED_SOUTHAMPTON_FALLBACK_IDS = new Set(
  VERIFIED_FINISHED_FIXTURES.map((fixture) => fixture.id)
);

export function isVerifiedPreviousClubFallbackFixture(fixture: any): boolean {
  const id = Number(fixture?.id ?? fixture?.event_id);
  return fixture?.is_fallback_fixture === true ||
    fixture?.fixture_source === "verified_southampton_previous_club_fallback" ||
    (Number.isSafeInteger(id) && VERIFIED_SOUTHAMPTON_FALLBACK_IDS.has(id));
}

export function isBenPreviousClubWindow(kickoff: string | null | undefined, seasonStartIso: string): boolean {
  const kickoffMs = Date.parse(String(kickoff ?? ""));
  const seasonStartMs = Date.parse(seasonStartIso);
  const loanMs = Date.parse(BEN_SHEFFIELD_LOAN_ISO);
  if (!Number.isFinite(kickoffMs) || !Number.isFinite(seasonStartMs) || !Number.isFinite(loanMs)) return false;
  return kickoffMs >= seasonStartMs && kickoffMs < loanMs;
}

export function getVerifiedSouthamptonFinishedFixtures(seasonStartIso: string): VerifiedPreviousClubFixture[] {
  return VERIFIED_FINISHED_FIXTURES
    .filter((fixture) => isBenPreviousClubWindow(fixture.kickoff_at, seasonStartIso))
    .sort((a, b) => fixtureKickoffMs(b) - fixtureKickoffMs(a));
}

export function mergePreviousClubFixtures(primary: any[], fallback: any[]): any[] {
  const merged = [...(Array.isArray(primary) ? primary : [])];
  const seen = new Set(merged.map(previousClubFixtureMatchKey).filter(Boolean));
  for (const fixture of Array.isArray(fallback) ? fallback : []) {
    const key = previousClubFixtureMatchKey(fixture);
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    merged.push(fixture);
  }
  return merged;
}
