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
