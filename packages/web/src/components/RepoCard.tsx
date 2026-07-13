import type { RepoT } from "@lunor/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { motion, useReducedMotion } from "framer-motion";
import { Code2, Copy, FolderOpen, Star, Terminal, Trash2 } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { api } from "../api/client.js";
import {
  activityLabel,
  fmtSize,
  rel,
  repoPathContext,
  repoStateLabel,
} from "../lib/format.js";
import { useRepoAction } from "../lib/useRepoAction.js";
import { AnimatedSize } from "./AnimatedMetric.js";
import { toast } from "./Toaster.js";

function dotColor(repo: RepoT) {
  if (repo.isMissing) return "var(--warn)";
  if (repo.gitStatus === "dirty") return "var(--warn)";
  return activityLabel(repo) === "active" ? "var(--ok)" : "var(--text-2)";
}

export function RepoCard({
  repo,
  from,
  variant = "default",
  depFolderCount,
  onClean,
  pathContextRepos = [],
}: {
  repo: RepoT;
  from: "/" | "/cleanup";
  variant?: "default" | "cleanup";
  depFolderCount?: number;
  onClean?: () => void;
  pathContextRepos?: Array<{ name: string; path: string }>;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate({ from });
  const reduceMotion = useReducedMotion();
  const repoAction = useRepoAction(repo.id);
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

  const sizeClass = repo.sizeBytes === null ? "size-shimmer" : "";
  const depsClass = repo.depsSizeBytes === null ? "size-shimmer" : "";

  return (
    // biome-ignore lint/a11y/useSemanticElements: contains nested interactive buttons, so a real <button> wrapper is invalid HTML
    <motion.div
      role="button"
      tabIndex={0}
      title={`Open ${repo.name}`}
      layout
      initial={{
        opacity: 0,
        transform: reduceMotion ? "translateY(0)" : "translateY(8px)",
      }}
      animate={{ opacity: 1, transform: "translateY(0)" }}
      whileHover={{
        transform: reduceMotion ? "translateY(0)" : "translateY(-2px)",
      }}
      transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
      className="group flex min-h-[214px] w-full flex-col rounded-[8px] border border-[var(--border)] bg-[var(--surface-1)] p-4 text-left hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]"
      onClick={() =>
        navigate({ search: (search) => ({ ...search, repo: repo.id }) })
      }
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          navigate({ search: (search) => ({ ...search, repo: repo.id }) });
        }
      }}
    >
      <div className="flex items-start gap-3">
        <span
          className="mt-1 h-2.5 w-2.5 rounded-full"
          style={{ background: dotColor(repo) }}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold leading-5">
                {repo.name}
              </p>
              <p className="mt-1 text-xs" style={{ color: "var(--text-2)" }}>
                {repoStateLabel(repo)}
              </p>
            </div>
            <button
              type="button"
              aria-label={repo.isPinned ? "Unpin" : "Pin"}
              title={repo.isPinned ? "Unpin" : "Pin"}
              className="motion-press rounded-md p-1 hover:bg-[var(--surface-3)]"
              style={{
                color: repo.isPinned ? "var(--accent)" : "var(--text-2)",
              }}
              onClick={(event) => {
                event.stopPropagation();
                pin.mutate();
              }}
            >
              <Star size={15} fill={repo.isPinned ? "var(--accent)" : "none"} />
            </button>
          </div>
          <p
            className="mt-2 truncate font-mono text-[12px]"
            style={{ color: "var(--text-3)" }}
            title={repo.path}
          >
            {repoPathContext(repo.path, repo.name, pathContextRepos)}
          </p>
        </div>
      </div>

      <div
        className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-[12px]"
        style={{ color: "var(--text-2)" }}
      >
        <p className="font-mono">{rel(repo.lastModifiedAt)}</p>
        <p className={`font-mono ${sizeClass}`}>
          <AnimatedSize value={repo.sizeBytes} />
        </p>
        {repo.currentBranch ? <p className="font-mono">{repo.currentBranch}</p> : <p className="font-mono" style={{ color: "var(--text-3)" }}>No branch</p>}
        <p className={`font-mono ${depsClass}`}>
          <AnimatedSize value={repo.depsSizeBytes} prefix="deps " />
        </p>
      </div>

      {variant === "cleanup" ? (
        <div className="mt-4 border-t border-[var(--border)] pt-4">
          <p className="text-xs" style={{ color: "var(--text-2)" }}>
            {fmtSize(repo.depsSizeBytes)} in {depFolderCount ?? 0} dependency
            folders
          </p>
          <button
            type="button"
            title="Clean dependencies"
            className="motion-press mt-3 inline-flex h-9 w-full items-center justify-center rounded-md bg-[var(--accent)] px-3 text-[12px] font-medium text-[var(--bg)] hover:brightness-110"
            onClick={(event) => {
              event.stopPropagation();
              onClean?.();
            }}
          >
            Clean dependencies
          </button>
        </div>
      ) : null}

      <div className="mt-auto grid grid-cols-4 gap-1 border-t border-[var(--border)] pt-3 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
        <CardAction
          icon={<Code2 size={13} />}
          label="Code"
          onClick={(event) => {
            event.stopPropagation();
            repoAction.mutate("open-vscode");
          }}
        />
        <CardAction
          icon={<Terminal size={13} />}
          label="Terminal"
          onClick={(event) => {
            event.stopPropagation();
            repoAction.mutate("open-terminal");
          }}
        />
        <CardAction
          icon={<FolderOpen size={13} />}
          label="Files"
          onClick={(event) => {
            event.stopPropagation();
            repoAction.mutate("open-file-manager");
          }}
        />
        <CardAction
          icon={<Copy size={13} />}
          label="Copy cd"
          onClick={(event) => {
            event.stopPropagation();
            navigator.clipboard
              .writeText(`cd "${repo.path}"`)
              .then(() => toast("cd command copied."));
          }}
        />
        {repo.isMissing ? (
          <CardAction
            icon={<Trash2 size={13} />}
            label="Remove"
            onClick={(event) => {
              event.stopPropagation();
              api(`/api/repos/${repo.id}/index`, { method: "DELETE" })
                .then(() => {
                  qc.invalidateQueries();
                  toast("Removed from index.");
                })
                .catch((error: Error) => toast(error.message));
            }}
          />
        ) : null}
      </div>
    </motion.div>
  );
}

function CardAction({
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
      whileTap={{ transform: "scale(0.97)" }}
      transition={{ duration: 0.12 }}
      className="inline-flex min-h-12 flex-col items-center justify-center gap-1 rounded-md px-1.5 py-1.5 text-[10px] font-medium leading-none hover:bg-[var(--surface-3)]"
      style={{ color: "var(--text-2)" }}
      onClick={onClick}
    >
      {icon}
      {label}
    </motion.button>
  );
}
