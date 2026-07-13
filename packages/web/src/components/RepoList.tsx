import type { RepoT } from "@lunor/shared";
import { Code2, FolderOpen, Terminal } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { fmtSize, rel, repoPathContext } from "../lib/format.js";
import { useRepoAction } from "../lib/useRepoAction.js";
import { AnimatedCount, AnimatedSize } from "./AnimatedMetric.js";

export function RepoList({
  repos,
  onOpenRepo,
  pathContextRepos = repos,
  lastScan,
}: {
  repos: RepoT[];
  onOpenRepo: (repoId: string, trigger?: HTMLElement) => void;
  pathContextRepos?: RepoT[];
  lastScan?: string | null;
}) {
  const total = repos.reduce((sum, repo) => sum + (repo.sizeBytes ?? 0), 0);
  return (
    <section className="repo-list" aria-label="Repositories">
      <div className="list-head">
        <b>
          <AnimatedCount value={repos.length} /> repositories
        </b>{" "}
        · <AnimatedSize value={total} /> indexed · last scan{" "}
        <span>{lastScan ? rel(lastScan) : "not yet"}</span>
      </div>
      {repos.map((repo) => (
        <RepoRow
          key={repo.id}
          repo={repo}
          onOpen={(trigger) => onOpenRepo(repo.id, trigger)}
          pathContextRepos={pathContextRepos}
        />
      ))}
    </section>
  );
}

export function RepoGrid({
  repos,
  onOpenRepo,
  pathContextRepos = repos,
}: {
  repos: RepoT[];
  onOpenRepo: (repoId: string, trigger?: HTMLElement) => void;
  pathContextRepos?: RepoT[];
}) {
  return (
    <section className="repo-grid" aria-label="Repositories">
      {repos.map((repo) => (
        <RepoGridCard
          key={repo.id}
          repo={repo}
          onOpen={(trigger) => onOpenRepo(repo.id, trigger)}
          pathContextRepos={pathContextRepos}
        />
      ))}
    </section>
  );
}

function RepoRow({
  repo,
  onOpen,
  pathContextRepos,
}: {
  repo: RepoT;
  onOpen: (trigger: HTMLElement) => void;
  pathContextRepos: RepoT[];
}) {
  const action = useRepoAction(repo.id);
  const state = repo.isMissing
    ? "Missing"
    : repo.gitStatus === "dirty"
      ? "Dirty"
      : rel(repo.lastModifiedAt).includes("d") &&
          Number.parseInt(rel(repo.lastModifiedAt), 10) > 14
        ? "Stale"
        : "Active";
  return (
    <div
      className="repo-row"
      aria-label={`Open details for ${repo.name}`}
      onClick={(event) => onOpen(event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(event.currentTarget);
        }
      }}
      role="button"
      tabIndex={0}
    >
      <span
        className={`status-dot ${state.toLowerCase()}`}
        title={state}
        aria-label={state}
      />
      <div className="repo-name">
        <span>{repo.name}</span>
        {repo.gitStatus === "dirty" ? (
          <span className="dirty-badge">dirty</span>
        ) : null}
      </div>
      <div className="repo-path" title={repo.path}>
        {repoPathContext(repo.path, repo.name, pathContextRepos)}
      </div>
      {repo.currentBranch ? (
        <span className="branch-chip">{repo.currentBranch}</span>
      ) : (
        <span />
      )}
      <div className="repo-size mono">
        <AnimatedSize value={repo.sizeBytes} />
      </div>
      <div
        className={`repo-deps mono ${repo.depsSizeBytes === null ? "muted" : ""}`}
      >
        {repo.depsSizeBytes === null ? (
          "no deps"
        ) : (
          <AnimatedSize value={repo.depsSizeBytes} prefix="deps " />
        )}
      </div>
      <div
        className={`repo-when mono ${state === "Stale" ? "muted" : ""}`}
        title={repo.lastModifiedAt ?? "No modification date"}
      >
        {rel(repo.lastModifiedAt).replace(" ago", "")}
      </div>
      <div className="row-actions">
        <Action
          label="Open in editor"
          icon={<Code2 size={14} />}
          onClick={(event) => {
            event.stopPropagation();
            action.mutate("open-vscode");
          }}
        />
        <Action
          label="Open terminal"
          icon={<Terminal size={14} />}
          onClick={(event) => {
            event.stopPropagation();
            action.mutate("open-terminal");
          }}
        />
        <Action
          label="Reveal in file manager"
          icon={<FolderOpen size={14} />}
          onClick={(event) => {
            event.stopPropagation();
            action.mutate("open-file-manager");
          }}
        />
      </div>
    </div>
  );
}

function RepoGridCard({
  repo,
  onOpen,
  pathContextRepos,
}: {
  repo: RepoT;
  onOpen: (trigger: HTMLElement) => void;
  pathContextRepos: RepoT[];
}) {
  const action = useRepoAction(repo.id);
  const state = repo.isMissing
    ? "Missing"
    : repo.gitStatus === "dirty"
      ? "Dirty"
      : "Active";
  const run = (
    event: MouseEvent<HTMLButtonElement>,
    command: "open-vscode" | "open-terminal" | "open-file-manager",
  ) => {
    event.stopPropagation();
    action.mutate(command);
  };
  return (
    <div
      className="repo-card-compact"
      aria-label={`Open details for ${repo.name}`}
      role="button"
      tabIndex={0}
      onClick={(event) => onOpen(event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(event.currentTarget);
        }
      }}
    >
      <div className="compact-line">
        <span
          className={`status-dot ${state.toLowerCase()}`}
          aria-label={state}
        />
        <b>{repo.name}</b>
        {repo.gitStatus === "dirty" ? (
          <span className="dirty-badge">dirty</span>
        ) : null}
        <div className="row-actions">
          <Action
            label="Open in editor"
            icon={<Code2 size={14} />}
            onClick={(event) => run(event, "open-vscode")}
          />
          <Action
            label="Open terminal"
            icon={<Terminal size={14} />}
            onClick={(event) => run(event, "open-terminal")}
          />
          <Action
            label="Reveal in file manager"
            icon={<FolderOpen size={14} />}
            onClick={(event) => run(event, "open-file-manager")}
          />
        </div>
      </div>
      <div className="repo-path" title={repo.path}>
        {repoPathContext(repo.path, repo.name, pathContextRepos)}
      </div>
      <div className="compact-meta">
        {repo.currentBranch ? (
          <span className="branch-chip">{repo.currentBranch}</span>
        ) : null}
        <AnimatedSize value={repo.sizeBytes} />
        {repo.depsSizeBytes === null ? (
          <span>no deps</span>
        ) : (
          <AnimatedSize value={repo.depsSizeBytes} prefix="deps " />
        )}
        <span>{rel(repo.lastModifiedAt).replace(" ago", "")}</span>
      </div>
    </div>
  );
}

function Action({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {icon}
    </button>
  );
}
