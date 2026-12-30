export const BSD_USAGE_API_FLUSH_INTERVAL_MS = 5 * 60 * 1000;

export function shouldFlushBsdApiUsage(
  lastFlushAt: number,
  now: number,
  intervalMs = BSD_USAGE_API_FLUSH_INTERVAL_MS
): boolean {
  return lastFlushAt <= 0 || now - lastFlushAt >= intervalMs;
}
