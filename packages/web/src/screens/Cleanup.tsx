import type {
  CleanupCandidateT,
  CleanupSummaryT,
  ScanFolderT,
} from "@lunor/shared";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import type { ReactNode } from "react";
import { ServerError } from "../App.js";
import { api } from "../api/client.js";
import { AnimatedCount, AnimatedSize } from "../components/AnimatedMetric.js";
import { AppHeader } from "../components/AppHeader.js";
import { DeleteDepsDialog } from "../components/DeleteDepsDialog.js";
import { ScanStrip } from "../components/ScanStrip.js";
import { SidePanel } from "../components/SidePanel.js";
import { cleanupStats } from "../lib/cleanupStats.js";
import { fmtSize, rel } from "../lib/format.js";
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
    enabled: Boolean(folders.data?.length),
  });
  const candidates = useQuery({
    queryKey: ["cleanup-candidates"],
    queryFn: () => api<CleanupCandidateT[]>("/api/cleanup/candidates"),
    enabled: Boolean(folders.data?.length),
  });
  if (folders.isLoading) return null;
  if (folders.isError) return <ServerError onRetry={() => folders.refetch()} />;
  if (!folders.data?.length) return <Onboarding />;
  const stats = cleanupStats(summary.data, candidates.data);
  const ordered = [...(candidates.data ?? [])].sort(
    (a, b) => (b.repo.depsSizeBytes ?? 0) - (a.repo.depsSizeBytes ?? 0),
  );
  const dialogCandidate = ordered.find(
    (candidate) => candidate.repo.id === dialogRepoId,
  );
  const currentRepo =
    ordered.find((candidate) => candidate.repo.id === search.repo)?.repo ??
    null;
  return (
    <main className="app-shell">
      <AppHeader />
      <ScanStrip />
      <section className="cleanup-content">
        <CleanupStats stats={stats} />
        <section className="clean-list">
          <div className="list-head">
            <b>Ranked by reclaimable size</b> · stale repos with dependency
            folders
          </div>
          {ordered.length ? (
            ordered.map((candidate) => (
              <CleanupRow
                key={candidate.repo.id}
                candidate={candidate}
                max={stats.largestCandidateBytes}
                onOpen={() => navigate({ search: { repo: candidate.repo.id } })}
                onClean={() => setDialogRepoId(candidate.repo.id)}
              />
            ))
          ) : (
            <p className="empty-state">No cleanup candidates right now.</p>
          )}
        </section>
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

function CleanupStats({ stats }: { stats: ReturnType<typeof cleanupStats> }) {
  return (
    <section className="stat-strip">
      <Stat
        value={<AnimatedSize value={stats.reclaimableBytes} />}
        label="reclaimable now"
        accent
      />
      <Stat
        value={<AnimatedSize value={stats.totalSizeBytes} />}
        label="indexed repos"
      />
      <Stat
        value={<AnimatedSize value={stats.totalDepsBytes} />}
        label="dependency weight"
      />
      <Stat
        value={<AnimatedCount value={stats.candidateCount} />}
        label="candidates"
      />
      <p className="stat-note">
        Cleanup deletes regenerable dependency folders only. Source files and
        Git history are never touched.
      </p>
    </section>
  );
}
function Stat({
  value,
  label,
  accent = false,
}: { value: ReactNode; label: string; accent?: boolean }) {
  return (
    <div className="stat">
      <span className={`stat-value mono ${accent ? "accent" : ""}`}>
        {value}
      </span>
      <span className="stat-label">{label}</span>
    </div>
  );
}
function CleanupRow({
  candidate,
  max,
  onOpen,
  onClean,
}: {
  candidate: CleanupCandidateT;
  max: number;
  onOpen: () => void;
  onClean: () => void;
}) {
  const size = candidate.repo.depsSizeBytes ?? 0;
  const width = max ? Math.max(4, (size / max) * 100) : 0;
  return (
    <div
      className="clean-row"
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter") onOpen();
      }}
      role="button"
      tabIndex={0}
    >
      <span className="status-dot stale" aria-label="Stale" />
      <div className="clean-repo">
        <b>{candidate.repo.name}</b>
        <span className="repo-path">{candidate.repo.path}</span>
      </div>
      <div className="clean-meta">
        Stale · modified{" "}
        {rel(candidate.repo.lastModifiedAt).replace(" ago", "")}
      </div>
      <div className="clean-size mono">
        <AnimatedSize value={size} />
      </div>
      <div className="sizebar">
        <span className="size-track">
          <span style={{ width: `${width}%` }} />
        </span>
        <span className="mono">
          <AnimatedSize value={size} /> in {candidate.depFolders.length} folders
          - {candidate.depFolders.map((folder) => folder.type).join(", ")}
        </span>
      </div>
      <button
        type="button"
        className="btn btn-danger-ghost"
        onClick={(event) => {
          event.stopPropagation();
          onClean();
        }}
      >
        Clean <AnimatedSize value={size} />…
      </button>
    </div>
  );
}
