// Odds and player-rating lookups are deliberately non-blocking until the
// Troy backend integration is connected. The UI keeps the original Ben layout
// and only renders a market/rating when a real value is available.
export async function getEventOdds(_eventId: number): Promise<null> {
  return null;
}
export async function getEventPlayerRating(_eventId: number, _playerId: number): Promise<null> {
  return null;
}
export async function getLeagueById(_leagueId: number): Promise<null> {
  return null;
}
