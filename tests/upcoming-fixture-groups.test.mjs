import test from "node:test";
import assert from "node:assert/strict";
import { filterUpcomingFixtures, groupUpcomingFixtures } from "../lib/upcoming-fixture-groups.ts";

const chileFixture = fixture => fixture.country === "Chile";

function fixtures() {
  return [
    { id: 1, tracked_team_type: "club" },
    { id: 2, tracked_team_type: "national", country: "Chile" },
    { id: 3, tracked_team_type: "club" },
    { id: 4, tracked_team_type: "club" },
    { id: 5, tracked_team_type: "national", country: "Chile" },
    { id: 6, tracked_team_type: "club" },
    { id: 7, tracked_team_type: "club" },
    { id: 8, tracked_team_type: "club" },
    { id: 9, tracked_team_type: "national", country: "Chile" },
    { id: 10, tracked_team_type: "club" },
    { id: 11, tracked_team_type: "national", country: "Chile" },
    { id: 12, tracked_team_type: "other" }
  ];
}

test("keeps five club fixtures even when two Chile fixtures are listed", () => {
  const groups = groupUpcomingFixtures(fixtures(), chileFixture, 5);
  assert.deepEqual(groups.club.map(fixture => fixture.id), [1, 3, 4, 6, 7]);
  assert.deepEqual(groups.national.map(fixture => fixture.id), [2, 5, 9, 11]);
});

test("applies the five-fixture limit independently to both groups", () => {
  const many = [
    ...Array.from({ length: 7 }, (_, i) => ({ id: i + 1, tracked_team_type: "club" })),
    ...Array.from({ length: 8 }, (_, i) => ({ id: i + 8, tracked_team_type: "national" }))
  ];
  const groups = groupUpcomingFixtures(many, chileFixture, 5);
  assert.equal(groups.club.length, 5);
  assert.equal(groups.national.length, 5);
});

test("preserves unclassified fixtures separately without mixing them into club or country groups", () => {
  const groups = groupUpcomingFixtures(fixtures(), chileFixture, 5);
  assert.deepEqual(groups.other.map(fixture => fixture.id), [12]);
});

test("removes past fixtures from the next-match list", () => {
  const now = Date.parse("2026-12-26T13:10:00Z");
  const upcoming = filterUpcomingFixtures([
    { id: 214246, date: "2026-12-26T12:30:00Z" },
    { id: 214253, time: { kickoff_at: "2026-12-29T19:45:00Z" } },
    { id: 214264, kickoff_at: "2027-01-01T17:30:00Z" }
  ], now);
  assert.deepEqual(upcoming.map(fixture => fixture.id), [214253, 214264]);
});

test("excludes the active live fixture even if its kickoff timestamp is still ahead", () => {
  const now = Date.parse("2026-12-26T12:29:00Z");
  const upcoming = filterUpcomingFixtures([
    { id: 214246, date: "2026-12-26T12:30:00Z" },
    { id: 214253, date: "2026-12-29T19:45:00Z" }
  ], now, 214246);
  assert.deepEqual(upcoming.map(fixture => fixture.id), [214253]);
});
