import type { RepoT } from "@lunor/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Code2, FolderOpen, Star, Terminal } from "lucide-react";
import { api } from "../api/client.js";
import { activityLabel, fmtSize, rel } from "../lib/format.js";
import { toast } from "./Toaster.js";

function dotColor(repo: RepoT) {
  if (repo.isMissing) return "var(--warn)";
  if (repo.gitStatus === "dirty") return "var(--warn)";
  return activityLabel(repo) === "active" ? "var(--ok)" : "var(--text-2)";
}

async function triggerAction(repoId: string, action: string) {
  await api(`/api/repos/${repoId}/${action}`, { method: "POST" });
}

export function RepoCard({
  repo,
  from,
}: {
  repo: RepoT;
  from: "/" | "/cleanup";
}) {
  const qc = useQueryClient();
  const navigate = useNavigate({ from });
  const pin = useMutation({
    mutationFn: () =>
      api(`/api/repos/${repo.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isPinned: !repo.isPinned }),
      }),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ["repos"] });
      const update = (old: RepoT[] | undefined) =>
        old?.map((row) =>
          row.id === repo.id ? { ...row, isPinned: !row.isPinned } : row,
        );
      qc.setQueriesData({ queryKey: ["repos"] }, update);
    },
    onError: (error) => {
      toast(error.message);
      qc.invalidateQueries({ queryKey: ["repos"] });
    },
    onSettled: () => qc.invalidateQueries(),
  });

  return (
    // biome-ignore lint/a11y/useSemanticElements: contains nested interactive buttons, so a real <button> wrapper is invalid HTML
    <div
      role="button"
      tabIndex={0}
      className="group w-72 shrink-0 rounded-xl border border-[var(--border)] p-4 text-left hover:border-[var(--border-strong)]"
      style={{ background: "var(--surface-1)" }}
      onClick={() =>
        navigate({ search: (search) => ({ ...search, repo: repo.id }) })
      }
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          navigate({ search: (search) => ({ ...search, repo: repo.id }) });
        }
      }}
    >
      <div className="flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ background: dotColor(repo) }}
        />
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
          {repo.name}
        </span>
        <button
          type="button"
          aria-label={repo.isPinned ? "Unpin" : "Pin"}
          style={{ color: repo.isPinned ? "var(--accent)" : "var(--text-2)" }}
          onClick={(event) => {
            event.stopPropagation();
            pin.mutate();
          }}
        >
          <Star size={15} fill={repo.isPinned ? "var(--accent)" : "none"} />
        </button>
      </div>
      <div
        className="mt-2 font-mono text-xs"
        style={{ color: "var(--text-2)" }}
      >
        {repo.stackMarkers.join(" · ") || "no markers"}
      </div>
      <div
        className="mt-3 font-mono text-xs leading-5"
        style={{ color: "var(--text-2)" }}
      >
        {rel(repo.lastModifiedAt)} · {fmtSize(repo.sizeBytes)} · deps{" "}
        {fmtSize(repo.depsSizeBytes)}
      </div>
      <div
        className="mt-1 font-mono text-xs"
        style={{ color: "var(--text-2)" }}
      >
        {activityLabel(repo)} · {repo.currentBranch ?? "branch unknown"}
      </div>
      <div className="mt-4 flex gap-2 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
        <button
          type="button"
          className="flex items-center gap-1 rounded-lg border border-[var(--border)] px-2 py-1 text-xs hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
          onClick={(event) => {
            event.stopPropagation();
            triggerAction(repo.id, "open-vscode").catch((error: Error) =>
              toast(error.message),
            );
          }}
        >
          <Code2 size={13} />
          Code
        </button>
        <button
          type="button"
          className="flex items-center gap-1 rounded-lg border border-[var(--border)] px-2 py-1 text-xs hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
          onClick={(event) => {
            event.stopPropagation();
            triggerAction(repo.id, "open-terminal").catch((error: Error) =>
              toast(error.message),
            );
          }}
        >
          <Terminal size={13} />
          Term
        </button>
        <button
          type="button"
          className="flex items-center gap-1 rounded-lg border border-[var(--border)] px-2 py-1 text-xs hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
          onClick={(event) => {
            event.stopPropagation();
            triggerAction(repo.id, "open-file-manager").catch((error: Error) =>
              toast(error.message),
            );
          }}
        >
          <FolderOpen size={13} />
          Files
        </button>
      </div>
    </div>
  );
}
