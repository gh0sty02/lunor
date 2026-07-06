import type { RepoT } from "@lunor/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Code2, Star, Terminal, Trash2 } from "lucide-react";
import { useRef } from "react";
import { api } from "../api/client.js";
import { activityLabel, fmtSize, rel } from "../lib/format.js";
import { toast } from "./Toaster.js";

async function triggerAction(repoId: string, action: string) {
  await api(`/api/repos/${repoId}/${action}`, { method: "POST" });
}

export function RepoList({
  repos,
  selectedIndex,
  onSelectIndex,
  onOpenRepo,
}: {
  repos: RepoT[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  onOpenRepo: (repoId: string) => void;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  const rowVirtualizer = useVirtualizer({
    count: repos.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 36,
    overscan: 8,
  });
  const pin = useMutation({
    mutationFn: ({ repoId, isPinned }: { repoId: string; isPinned: boolean }) =>
      api(`/api/repos/${repoId}`, {
        method: "PATCH",
        body: JSON.stringify({ isPinned }),
      }),
    onMutate: async ({ repoId, isPinned }) => {
      await qc.cancelQueries({ queryKey: ["repos"] });
      qc.setQueriesData({ queryKey: ["repos"] }, (old: RepoT[] | undefined) =>
        old?.map((row) => (row.id === repoId ? { ...row, isPinned } : row)),
      );
    },
    onError: (error) => {
      toast(error.message);
      qc.invalidateQueries({ queryKey: ["repos"] });
    },
    onSettled: () => qc.invalidateQueries(),
  });
  const remove = useMutation({
    mutationFn: (repoId: string) =>
      api(`/api/repos/${repoId}/index`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries();
      toast("Removed from index.");
    },
    onError: (error) => toast(error.message),
  });

  return (
    <div
      ref={parentRef}
      className="overflow-auto rounded-2xl"
      style={{
        height: `min(70vh, ${Math.max(repos.length * 36, 36)}px)`,
        background: "var(--surface-1)",
        border: "1px solid var(--border)",
      }}
    >
      <div
        style={{
          height: rowVirtualizer.getTotalSize(),
          position: "relative",
        }}
      >
        {rowVirtualizer.getVirtualItems().map((item) => {
          const repo = repos[item.index];
          if (!repo) return null;
          const selected = item.index === selectedIndex;
          return (
            // biome-ignore lint/a11y/useKeyWithClickEvents: keyboard opening is handled by the parent list's Enter key handler
            <div
              key={repo.id}
              className="group absolute left-0 top-0 flex w-full items-center gap-3 px-4 text-sm"
              style={{
                transform: `translateY(${item.start}px)`,
                height: item.size,
                borderBottom: "1px solid var(--border)",
                background: selected ? "var(--accent-soft)" : "transparent",
                opacity: repo.isMissing ? 0.58 : 1,
              }}
              onMouseEnter={() => onSelectIndex(item.index)}
              onClick={() => onOpenRepo(repo.id)}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  background:
                    repo.isMissing || repo.gitStatus === "dirty"
                      ? "var(--warn)"
                      : activityLabel(repo) === "active"
                        ? "var(--ok)"
                        : "var(--text-2)",
                }}
              />
              <span className="w-60 truncate font-semibold">{repo.name}</span>
              <span
                className="w-36 truncate font-mono text-xs"
                style={{ color: "var(--text-2)" }}
              >
                {repo.stackMarkers.join(" · ")}
              </span>
              <span className="w-24 font-mono text-xs">
                {rel(repo.lastModifiedAt)}
              </span>
              <span className="w-24 font-mono text-xs">
                {fmtSize(repo.sizeBytes)}
              </span>
              <span className="w-24 font-mono text-xs">
                {fmtSize(repo.depsSizeBytes)}
              </span>
              <button
                type="button"
                className="flex w-8 items-center justify-center"
                style={{
                  color: repo.isPinned ? "var(--accent)" : "var(--text-2)",
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  pin.mutate({ repoId: repo.id, isPinned: !repo.isPinned });
                }}
              >
                <Star
                  size={14}
                  fill={repo.isPinned ? "var(--accent)" : "none"}
                />
              </button>
              <span className="w-6 text-center" title={repo.note ?? ""}>
                {repo.note ? "•" : ""}
              </span>
              <div className="ml-auto flex gap-2 opacity-0 transition group-hover:opacity-100">
                <button
                  type="button"
                  className="flex items-center gap-1 rounded border border-[var(--border)] px-2 py-1 text-[11px] hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
                  onClick={(event) => {
                    event.stopPropagation();
                    triggerAction(repo.id, "open-vscode").catch(
                      (error: Error) => toast(error.message),
                    );
                  }}
                >
                  <Code2 size={12} />
                  Code
                </button>
                <button
                  type="button"
                  className="flex items-center gap-1 rounded border border-[var(--border)] px-2 py-1 text-[11px] hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
                  onClick={(event) => {
                    event.stopPropagation();
                    triggerAction(repo.id, "open-terminal").catch(
                      (error: Error) => toast(error.message),
                    );
                  }}
                >
                  <Terminal size={12} />
                  Term
                </button>
                {repo.isMissing ? (
                  <button
                    type="button"
                    className="flex items-center gap-1 rounded border border-[var(--border)] px-2 py-1 text-[11px] hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
                    onClick={(event) => {
                      event.stopPropagation();
                      remove.mutate(repo.id);
                    }}
                  >
                    <Trash2 size={12} />
                    Remove
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
