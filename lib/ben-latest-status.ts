export function latestPlayedFromPlayerPage(data: any): boolean {
  const lastFixture = data?.last_fixture ?? null;
  const latestStatus =
    lastFixture?.player_status ??
    data?.player_status?.latest_match ??
    null;

  return latestStatus?.played === true;
}
