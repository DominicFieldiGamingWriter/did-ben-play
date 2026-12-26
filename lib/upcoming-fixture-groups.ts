export type UpcomingFixtureLike = {
  tracked_team_type?: string | null;
  team_type?: string | null;
  [key: string]: any;
};

export type UpcomingFixtureGroups<T extends UpcomingFixtureLike> = {
  club: T[];
  national: T[];
  other: T[];
};

export function groupUpcomingFixtures<T extends UpcomingFixtureLike>(
  fixtures: T[],
  isNationalFixture: (fixture: T) => boolean = () => false,
  limitPerGroup = 5
): UpcomingFixtureGroups<T> {
  const groups: UpcomingFixtureGroups<T> = {
    club: [],
    national: [],
    other: []
  };

  for (const fixture of Array.isArray(fixtures) ? fixtures : []) {
    const teamType = String(
      fixture?.tracked_team_type ?? fixture?.team_type ?? ""
    ).trim().toLowerCase();

    if (teamType === "club") {
      groups.club.push(fixture);
    } else if (teamType === "national" || isNationalFixture(fixture)) {
      groups.national.push(fixture);
    } else {
      groups.other.push(fixture);
    }
  }

  const safeLimit = Number.isFinite(limitPerGroup)
    ? Math.max(0, Math.floor(limitPerGroup))
    : 5;

  return {
    club: groups.club.slice(0, safeLimit),
    national: groups.national.slice(0, safeLimit),
    other: groups.other.slice(0, safeLimit)
  };
}

/**
 * Keep only future fixtures, and optionally exclude the live fixture instance
 * even if its kickoff timestamp is slightly ahead of the current clock.
 */
export function filterUpcomingFixtures<T extends UpcomingFixtureLike>(
  fixtures: T[],
  now = Date.now(),
  excludedFixtureId?: number
): T[] {
  const excludedId = Number(excludedFixtureId);
  return (Array.isArray(fixtures) ? fixtures : []).filter((fixture: any) => {
    const kickoff = fixture?.time?.kickoff_at ?? fixture?.time?.start_time ??
      fixture?.kickoff_at ?? fixture?.kickoff ?? fixture?.event_date ??
      fixture?.date ?? fixture?.start_time;
    const kickoffMs = typeof kickoff === "string" ? Date.parse(kickoff) : NaN;
    const fixtureId = Number(fixture?.id ?? fixture?.event_id);
    if (Number.isSafeInteger(excludedId) && excludedId > 0 && fixtureId === excludedId) return false;
    return Number.isFinite(kickoffMs) && kickoffMs > now;
  });
}
