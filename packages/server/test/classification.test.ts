import { describe, expect, it } from "vitest";
import {
  activityOf,
  isCleanupCandidate,
} from "../src/services/classification.js";

const day = 86_400_000;
const NOW = Date.parse("2026-07-06T00:00:00Z");
const iso = (daysAgo: number) => new Date(NOW - daysAgo * day).toISOString();

describe("classification", () => {
  it("active within 14 days, warm within 90, stale beyond", () => {
    expect(
      activityOf({ lastOpenedAt: iso(3), lastModifiedAt: null }, NOW),
    ).toBe("active");
    expect(
      activityOf({ lastOpenedAt: null, lastModifiedAt: iso(50) }, NOW),
    ).toBe("warm");
    expect(
      activityOf({ lastOpenedAt: iso(200), lastModifiedAt: iso(150) }, NOW),
    ).toBe("stale");
    expect(activityOf({ lastOpenedAt: null, lastModifiedAt: null }, NOW)).toBe(
      "stale",
    );
  });

  it("cleanup candidate: >300MB deps and not active", () => {
    const big = 400 * 1024 * 1024;
    expect(
      isCleanupCandidate(
        { depsSizeBytes: big, lastOpenedAt: iso(100), lastModifiedAt: null },
        NOW,
      ),
    ).toBe(true);
    expect(
      isCleanupCandidate(
        { depsSizeBytes: big, lastOpenedAt: iso(2), lastModifiedAt: null },
        NOW,
      ),
    ).toBe(false);
    expect(
      isCleanupCandidate(
        { depsSizeBytes: 1000, lastOpenedAt: iso(100), lastModifiedAt: null },
        NOW,
      ),
    ).toBe(false);
    expect(
      isCleanupCandidate(
        { depsSizeBytes: null, lastOpenedAt: iso(100), lastModifiedAt: null },
        NOW,
      ),
    ).toBe(false);
  });
});
