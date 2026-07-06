const DAY = 86_400_000;
const CLEANUP_DEPS_THRESHOLD = 300 * 1024 * 1024;

type Dates = {
  lastOpenedAt: string | null;
  lastModifiedAt: string | null;
};

function newestMs(row: Dates): number | null {
  const times = [row.lastOpenedAt, row.lastModifiedAt]
    .filter((value): value is string => value !== null)
    .map((value) => Date.parse(value));
  return times.length > 0 ? Math.max(...times) : null;
}

export function activityOf(
  row: Dates,
  nowMs = Date.now(),
): "active" | "warm" | "stale" {
  const newest = newestMs(row);
  if (newest === null) return "stale";
  const age = nowMs - newest;
  if (age <= 14 * DAY) return "active";
  if (age <= 90 * DAY) return "warm";
  return "stale";
}

export function staleDays(row: Dates, nowMs = Date.now()): number {
  const newest = newestMs(row);
  return newest === null
    ? Number.MAX_SAFE_INTEGER
    : Math.floor((nowMs - newest) / DAY);
}

export function isCleanupCandidate(
  row: Dates & { depsSizeBytes: number | null },
  nowMs = Date.now(),
): boolean {
  if (
    row.depsSizeBytes === null ||
    row.depsSizeBytes <= CLEANUP_DEPS_THRESHOLD
  ) {
    return false;
  }
  return activityOf(row, nowMs) !== "active";
}
