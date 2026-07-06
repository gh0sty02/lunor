import type {
  CleanupCandidateT,
  CleanupSummaryT,
  ScanFolderT,
} from "@lunor/shared";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { HardDrive, Layers3, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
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
      <section className="mx-auto max-w-[1400px] space-y-8 px-6 py-6">
        <div className="grid gap-4 md:grid-cols-3">
          <MetricCard
            icon={<HardDrive size={15} />}
            label="Repo size"
            value={fmtSize(summary.data?.totalSizeBytes ?? null)}
          />
          <MetricCard
            icon={<Layers3 size={15} />}
            label="Dependency weight"
            value={fmtSize(summary.data?.totalDepsBytes ?? null)}
          />
          <MetricCard
            icon={<Trash2 size={15} />}
            label="Candidates"
            value={String(summary.data?.candidateCount ?? 0)}
          />
        </div>

        <section className="space-y-3">
          <div>
            <h2 className="text-[13px] font-semibold leading-5">
              Ranked candidates
            </h2>
            <p className="mt-1 text-xs" style={{ color: "var(--text-2)" }}>
              Review stale repos with sizable dependency folders before deleting
              anything from disk.
            </p>
          </div>
          {(candidates.data ?? []).length === 0 ? (
            <p
              className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-1)] p-8 text-center text-sm"
              style={{ color: "var(--text-2)" }}
            >
              No cleanup candidates right now. Lunor will list stale repos with
              sizable dependency folders here.
            </p>
          ) : (
            <motion.div
              layout
              className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-3"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {(candidates.data ?? []).map((candidate) => (
                <RepoCard
                  key={candidate.repo.id}
                  repo={candidate.repo}
                  from="/cleanup"
                  variant="cleanup"
                  staleDays={candidate.staleDays}
                  depFolderCount={candidate.depFolders.length}
                  onClean={() => setDialogRepoId(candidate.repo.id)}
                />
              ))}
            </motion.div>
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

function MetricCard({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-1)] p-4">
      <div
        className="flex items-center gap-2 text-xs"
        style={{ color: "var(--text-2)" }}
      >
        {icon}
        {label}
      </div>
      <p className="mt-3 text-2xl font-semibold">{value}</p>
    </div>
  );
}
