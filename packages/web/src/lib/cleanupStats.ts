import type { CleanupCandidateT, CleanupSummaryT } from "@lunor/shared";

export function cleanupStats(
  summary: CleanupSummaryT | undefined,
  candidates: CleanupCandidateT[] | undefined,
) {
  const candidateList = candidates ?? [];
  const reclaimableBytes = candidateList.reduce(
    (sum, candidate) => sum + (candidate.repo.depsSizeBytes ?? 0),
    0,
  );
  const largestCandidate =
    candidateList
      .slice()
      .sort(
        (a, b) => (b.repo.depsSizeBytes ?? 0) - (a.repo.depsSizeBytes ?? 0),
      )[0] ?? null;
  const totalSizeBytes = summary?.totalSizeBytes ?? 0;
  const totalDepsBytes = summary?.totalDepsBytes ?? 0;

  return {
    totalSizeBytes,
    totalDepsBytes,
    reclaimableBytes,
    candidateCount: summary?.candidateCount ?? candidateList.length,
    largestCandidateName: largestCandidate?.repo.name ?? null,
    largestCandidateBytes: largestCandidate?.repo.depsSizeBytes ?? 0,
    dependencyShare:
      totalSizeBytes > 0
        ? Math.round((totalDepsBytes / totalSizeBytes) * 100)
        : 0,
  };
}
