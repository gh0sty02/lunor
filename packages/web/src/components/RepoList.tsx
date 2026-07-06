import type { RepoT } from "@lunor/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import { motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Code2,
  FolderOpen,
  Star,
  Terminal,
  Trash2,
} from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { useLayoutEffect, useRef } from "react";
import { api } from "../api/client.js";
import { fmtSize, repoStateLabel, shortPath } from "../lib/format.js";
import { restoreVirtualScrollTop } from "../lib/virtualScroll.js";
import { toast } from "./Toaster.js";

const SORT_NAME = {
  sort: "name",
  label: "Repo",
  direction: "asc" as const,
};
const SORT_SIZE = {
  sort: "size",
  label: "Repo size",
  direction: "desc" as const,
};
const SORT_DEPS_SIZE = {
  sort: "deps-size",
  label: "Dependency size",
  direction: "desc" as const,
};

export function RepoList({
  repos,
  selectedIndex,
  onSelectIndex,
  onOpenRepo,
  sort,
  sortDirection,
  onSortChange,
}: {
  repos: RepoT[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  onOpenRepo: (repoId: string) => void;
  sort: string;
  sortDirection: "asc" | "desc";
  onSortChange: (sort: string, direction: "asc" | "desc") => void;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const savedScrollTop = useRef<number | null>(null);
  const qc = useQueryClient();
  const rowVirtualizer = useVirtualizer({
    count: repos.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 52,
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
  const repoAction = useMutation({
    mutationFn: ({ repoId, action }: { repoId: string; action: string }) =>
      api(`/api/repos/${repoId}/${action}`, { method: "POST" }),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ["repo-events", variables.repoId] });
      qc.invalidateQueries({ queryKey: ["repos"] });
      toast("Repo action completed.");
    },
    onError: (error) => toast(`Could not open repo. ${error.message}`),
  });
  useLayoutEffect(() => {
    restoreVirtualScrollTop(parentRef.current, savedScrollTop);
  });
  const handleSortChange = (
    nextSort: string,
    nextDirection: "asc" | "desc",
  ) => {
    savedScrollTop.current = parentRef.current?.scrollTop ?? null;
    onSortChange(nextSort, nextDirection);
  };

  return (
    <div className="overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--surface-1)]">
      <div
        className="grid grid-cols-[minmax(0,1.8fr)_minmax(0,1.4fr)_120px_110px_130px_132px] gap-4 border-b border-[var(--border)] px-4 py-3 text-[11px] font-medium uppercase tracking-[0.08em]"
        style={{ color: "var(--text-3)" }}
      >
        <SortableHeader
          column={SORT_NAME}
          activeSort={sort}
          activeDirection={sortDirection}
          onSortChange={handleSortChange}
        />
        <span>Path</span>
        <span>State</span>
        <SortableHeader
          column={SORT_SIZE}
          activeSort={sort}
          activeDirection={sortDirection}
          onSortChange={handleSortChange}
        />
        <SortableHeader
          column={SORT_DEPS_SIZE}
          activeSort={sort}
          activeDirection={sortDirection}
          onSortChange={handleSortChange}
        />
        <span>Actions</span>
      </div>
      <div
        ref={parentRef}
        data-repo-list-scroll
        className="overflow-auto"
        style={{
          height: `min(70vh, ${Math.max(repos.length * 52, 52)}px)`,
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
                className="group absolute left-0 top-0 grid w-full grid-cols-[minmax(0,1.8fr)_minmax(0,1.4fr)_120px_110px_130px_132px] items-center gap-4 px-4 text-[13px]"
                style={{
                  transform: `translateY(${item.start}px)`,
                  height: item.size,
                  borderBottom: "1px solid var(--border)",
                  background: selected ? "var(--surface-2)" : "transparent",
                  opacity: repo.isMissing ? 0.62 : 1,
                }}
                onMouseEnter={() => onSelectIndex(item.index)}
                onClick={() => onOpenRepo(repo.id)}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        background:
                          repo.isMissing || repo.gitStatus === "dirty"
                            ? "var(--warn)"
                            : "var(--ok)",
                      }}
                    />
                    <span className="truncate font-medium">{repo.name}</span>
                    <button
                      type="button"
                      aria-label={repo.isPinned ? "Unpin repo" : "Pin repo"}
                      title={repo.isPinned ? "Unpin repo" : "Pin repo"}
                      className="rounded p-1 hover:bg-[var(--surface-3)]"
                      style={{
                        color: repo.isPinned
                          ? "var(--accent)"
                          : "var(--text-3)",
                      }}
                      onClick={(event) => {
                        event.stopPropagation();
                        pin.mutate({
                          repoId: repo.id,
                          isPinned: !repo.isPinned,
                        });
                      }}
                    >
                      <Star
                        size={13}
                        fill={repo.isPinned ? "var(--accent)" : "none"}
                      />
                    </button>
                  </div>
                </div>
                <span
                  className="truncate font-mono text-[12px]"
                  style={{ color: "var(--text-2)" }}
                  title={repo.path}
                >
                  {shortPath(repo.path)}
                </span>
                <span
                  className="truncate text-xs"
                  style={{ color: "var(--text-2)" }}
                >
                  {repoStateLabel(repo)}
                </span>
                <span
                  className={`font-mono text-[12px] ${repo.sizeBytes === null ? "size-shimmer" : ""}`}
                >
                  {fmtSize(repo.sizeBytes)}
                </span>
                <span
                  className={`font-mono text-[12px] ${repo.depsSizeBytes === null ? "size-shimmer" : ""}`}
                >
                  {fmtSize(repo.depsSizeBytes)}
                </span>
                <div className="flex justify-end gap-1">
                  <InlineAction
                    icon={<Code2 size={12} />}
                    label="Code"
                    onClick={(event) => {
                      event.stopPropagation();
                      repoAction.mutate({
                        repoId: repo.id,
                        action: "open-vscode",
                      });
                    }}
                  />
                  <InlineAction
                    icon={<Terminal size={12} />}
                    label="Terminal"
                    onClick={(event) => {
                      event.stopPropagation();
                      repoAction.mutate({
                        repoId: repo.id,
                        action: "open-terminal",
                      });
                    }}
                  />
                  <InlineAction
                    icon={<FolderOpen size={12} />}
                    label="Files"
                    onClick={(event) => {
                      event.stopPropagation();
                      repoAction.mutate({
                        repoId: repo.id,
                        action: "open-file-manager",
                      });
                    }}
                  />
                  {repo.isMissing ? (
                    <InlineAction
                      icon={<Trash2 size={12} />}
                      label="Remove"
                      onClick={(event) => {
                        event.stopPropagation();
                        remove.mutate(repo.id);
                      }}
                    />
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function SortableHeader({
  column,
  activeSort,
  activeDirection,
  onSortChange,
}: {
  column: typeof SORT_NAME | typeof SORT_SIZE | typeof SORT_DEPS_SIZE;
  activeSort: string;
  activeDirection: "asc" | "desc";
  onSortChange: (sort: string, direction: "asc" | "desc") => void;
}) {
  const reverseDirection = activeDirection === "asc" ? "desc" : "asc";
  const active = column.sort === activeSort;
  const visibleDirection = active ? activeDirection : column.direction;
  const Icon = active
    ? visibleDirection === "asc"
      ? ArrowUp
      : ArrowDown
    : ArrowUpDown;
  return (
    <button
      type="button"
      title={`Sort by ${column.label}`}
      className="inline-flex items-center gap-1 whitespace-nowrap text-left uppercase tracking-[0.08em] hover:text-[var(--text-1)]"
      style={{ color: active ? "var(--text-1)" : "inherit" }}
      onClick={() =>
        onSortChange(column.sort, active ? reverseDirection : column.direction)
      }
    >
      {column.label}
      <Icon size={11} style={{ opacity: active ? 1 : 0.45 }} />
    </button>
  );
}

function InlineAction({
  icon,
  label,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <motion.button
      type="button"
      title={label}
      aria-label={label}
      whileTap={{ scale: 0.97 }}
      transition={{ duration: 0.12 }}
      className="group/action relative inline-flex items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface-2)] p-1.5 hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
      onClick={onClick}
    >
      {icon}
      <span
        className="pointer-events-none absolute left-1/2 top-full z-10 mt-1 -translate-x-1/2 whitespace-nowrap rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[11px] opacity-0 shadow-sm transition-opacity duration-100 group-hover/action:opacity-100"
        style={{ color: "var(--text-1)" }}
      >
        {label}
      </span>
    </motion.button>
  );
}
