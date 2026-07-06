import type {
  CleanupCandidateT,
  CleanupSummaryT,
  ScanFolderT,
} from "@lunor/shared";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "../api/client.js";
import { AppHeader } from "../components/AppHeader.js";
import { DeleteDepsDialog } from "../components/DeleteDepsDialog.js";
import { RepoCard } from "../components/RepoCard.js";
import { ScanStrip } from "../components/ScanStrip.js";
import { SidePanel } from "../components/SidePanel.js";
import { fmtSize } from "../lib/format.js";
import { Onboarding } from "./Onboarding.js";

export function Cleanup() {
  const search = useSearch({ from: "/cleanup" });
  const navigate = useNavigate({ from: "/cleanup" });
  const [dialogRepoId, setDialogRepoId] = useState("");
  const folders = useQuery({
    queryKey: ["scan-folders"],
    queryFn: () => api<ScanFolderT[]>("/api/scan-folders"),
  });
  const summary = useQuery({
    queryKey: ["cleanup-summary"],
    queryFn: () => api<CleanupSummaryT>("/api/cleanup/summary"),
    enabled: (folders.data?.length ?? 0) > 0,
  });
  const candidates = useQuery({
    queryKey: ["cleanup-candidates"],
    queryFn: () => api<CleanupCandidateT[]>("/api/cleanup/candidates"),
    enabled: (folders.data?.length ?? 0) > 0,
  });

  if (folders.isLoading) return null;
  if ((folders.data?.length ?? 0) === 0) return <Onboarding />;

  const currentRepo =
    candidates.data?.find((candidate) => candidate.repo.id === search.repo)
      ?.repo ?? null;
  const dialogCandidate = candidates.data?.find(
    (candidate) => candidate.repo.id === dialogRepoId,
  );

  return (
    <main className="min-h-screen pb-12">
      <AppHeader title="Cleanup" />
      <ScanStrip />
      <section className="mx-auto grid max-w-[1400px] gap-4 px-6 py-6 md:grid-cols-3">
        <div
          className="rounded-2xl p-4"
          style={{ background: "var(--surface-1)" }}
        >
          <p
            className="text-xs uppercase tracking-[0.22em]"
            style={{ color: "var(--text-2)" }}
          >
            Total Repo Size
          </p>
          <p className="mt-3 text-2xl font-semibold">
            {fmtSize(summary.data?.totalSizeBytes ?? null)}
          </p>
        </div>
        <div
          className="rounded-2xl p-4"
          style={{ background: "var(--surface-1)" }}
        >
          <p
            className="text-xs uppercase tracking-[0.22em]"
            style={{ color: "var(--text-2)" }}
          >
            Dependency Weight
          </p>
          <p className="mt-3 text-2xl font-semibold">
            {fmtSize(summary.data?.totalDepsBytes ?? null)}
          </p>
        </div>
        <div
          className="rounded-2xl p-4"
          style={{ background: "var(--surface-1)" }}
        >
          <p
            className="text-xs uppercase tracking-[0.22em]"
            style={{ color: "var(--text-2)" }}
          >
            Candidates
          </p>
          <p className="mt-3 text-2xl font-semibold">
            {summary.data?.candidateCount ?? 0}
          </p>
        </div>
      </section>
      <section className="mx-auto max-w-[1400px] px-6">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-[0.22em]">
            Ranked Candidates
          </h2>
        </div>
        {(candidates.data ?? []).length === 0 ? (
          <p
            className="mt-4 rounded-2xl p-8 text-center text-sm"
            style={{ color: "var(--text-2)", background: "var(--surface-1)" }}
          >
            No cleanup candidates right now. Repos show up here once they go
            stale with sizable dependency folders.
          </p>
        ) : (
          <div className="fade-scroll mt-4 flex gap-4 overflow-x-auto pb-2">
            {(candidates.data ?? []).map((candidate) => (
              <div key={candidate.repo.id} className="space-y-3">
                <RepoCard repo={candidate.repo} from="/cleanup" />
                <div
                  className="rounded-xl p-3 text-xs"
                  style={{
                    background: "var(--surface-1)",
                    color: "var(--text-2)",
                  }}
                >
                  <p>{candidate.staleDays} stale days</p>
                  <p>{candidate.depFolders.length} dependency folders</p>
                  <button
                    type="button"
                    className="mt-3 rounded-lg px-3 py-2 text-sm"
                    style={{ border: "1px solid var(--border)" }}
                    onClick={() => setDialogRepoId(candidate.repo.id)}
                  >
                    Clean
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      {search.repo ? (
        <SidePanel
          repo={currentRepo}
          repoId={search.repo}
          onClose={() => navigate({ search: { repo: "" } })}
          onClearSelection={() => navigate({ search: { repo: "" } })}
        />
      ) : null}
      {dialogCandidate ? (
        <DeleteDepsDialog
          repoId={dialogCandidate.repo.id}
          folders={dialogCandidate.depFolders.map((folder) => ({
            ...folder,
            repoId: dialogCandidate.repo.id,
            lastSeenAt: dialogCandidate.repo.lastModifiedAt ?? "",
          }))}
          onDone={() => setDialogRepoId("")}
          onClose={() => setDialogRepoId("")}
        />
      ) : null}
    </main>
  );
}
