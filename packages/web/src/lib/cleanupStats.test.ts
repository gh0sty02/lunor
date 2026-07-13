import assert from "node:assert/strict";
import { test } from "node:test";
import type { CleanupCandidateT } from "@lunor/shared";
import { cleanupStats } from "./cleanupStats.js";

function candidate(
  name: string,
  depsSizeBytes: number | null,
): CleanupCandidateT {
  return {
    repo: {
      id: name,
      name,
      path: `/workspace/${name}`,
      scanFolderId: "scan",
      remoteUrl: null,
      currentBranch: "main",
      gitStatus: "clean",
      lastModifiedAt: null,
      lastOpenedAt: null,
      openCount: 0,
      sizeBytes: depsSizeBytes,
      depsSizeBytes,
      note: null,
      stackMarkers: [],
      isPinned: false,
      isArchived: false,
      isMissing: false,
    },
    staleDays: 120,
    depFolders: [],
  };
}

test("cleanupStats derives reclaimable storage and dependency share", () => {
  const stats = cleanupStats(
    {
      totalSizeBytes: 1000,
      totalDepsBytes: 250,
      candidateCount: 2,
    },
    [candidate("api", 100), candidate("web", 150)],
  );

  assert.equal(stats.reclaimableBytes, 250);
  assert.equal(stats.dependencyShare, 25);
  assert.equal(stats.largestCandidateName, "web");
  assert.equal(stats.largestCandidateBytes, 150);
});

test("cleanupStats handles empty data without vague nulls", () => {
  const stats = cleanupStats(undefined, undefined);

  assert.equal(stats.totalSizeBytes, 0);
  assert.equal(stats.candidateCount, 0);
  assert.equal(stats.largestCandidateName, null);
  assert.equal(stats.dependencyShare, 0);
});
