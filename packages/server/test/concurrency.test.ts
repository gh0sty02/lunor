import { describe, expect, it } from "vitest";
import { mapWithConcurrency } from "../src/services/concurrency.js";

describe("mapWithConcurrency", () => {
  it("returns results in input order regardless of completion order", async () => {
    const delays = [30, 10, 20, 0];
    const results = await mapWithConcurrency(delays, 2, async (ms, i) => {
      await new Promise((resolve) => setTimeout(resolve, ms));
      return i;
    });
    expect(results).toEqual([0, 1, 2, 3]);
  });

  it("never runs more than `limit` callbacks concurrently", async () => {
    let active = 0;
    let maxActive = 0;
    await mapWithConcurrency(
      Array.from({ length: 10 }, (_, i) => i),
      3,
      async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 5));
        active--;
      },
    );
    expect(maxActive).toBeLessThanOrEqual(3);
  });

  it("handles an empty array", async () => {
    const results = await mapWithConcurrency([], 4, async () => 1);
    expect(results).toEqual([]);
  });

  it("waits for in-flight callbacks before rejecting", async () => {
    let siblingCompleted = false;

    await expect(
      mapWithConcurrency([0, 1], 2, async (item) => {
        if (item === 0) {
          await new Promise((resolve) => setTimeout(resolve, 5));
          throw new Error("boom");
        }
        await new Promise((resolve) => setTimeout(resolve, 25));
        siblingCompleted = true;
        return item;
      }),
    ).rejects.toThrow("boom");

    expect(siblingCompleted).toBe(true);
  });
});
