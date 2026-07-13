import type { RepoT } from "@lunor/shared";
import { Code2, FolderOpen, Terminal } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { useRepoAction } from "../lib/useRepoAction.js";
import { fmtSize, rel, repoPathContext } from "../lib/format.js";

export function RepoList({ repos, onOpenRepo, pathContextRepos = repos, lastScan }: { repos: RepoT[]; onOpenRepo: (repoId: string) => void; pathContextRepos?: RepoT[]; lastScan?: string | null }) {
  const total = repos.reduce((sum, repo) => sum + (repo.sizeBytes ?? 0), 0);
  return <section className="repo-list" aria-label="Repositories">
    <div className="list-head"><b>{repos.length} repositories</b> · {fmtSize(total)} indexed · last scan <span>{lastScan ? rel(lastScan) : "not yet"}</span></div>
    {repos.map((repo) => <RepoRow key={repo.id} repo={repo} onOpen={() => onOpenRepo(repo.id)} pathContextRepos={pathContextRepos} />)}
  </section>;
}

function RepoRow({ repo, onOpen, pathContextRepos }: { repo: RepoT; onOpen: () => void; pathContextRepos: RepoT[] }) {
  const action = useRepoAction(repo.id);
  const state = repo.isMissing ? "Missing" : repo.gitStatus === "dirty" ? "Dirty" : rel(repo.lastModifiedAt).includes("d") && Number.parseInt(rel(repo.lastModifiedAt), 10) > 14 ? "Stale" : "Active";
  return <div className="repo-row" onClick={onOpen} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpen(); } }} role="button" tabIndex={0}>
    <span className={`status-dot ${state.toLowerCase()}`} title={state} aria-label={state} />
    <div className="repo-name"><span>{repo.name}</span>{repo.gitStatus === "dirty" ? <span className="dirty-badge">dirty</span> : null}</div>
    <div className="repo-path" title={repo.path}>{repoPathContext(repo.path, repo.name, pathContextRepos)}</div>
    {repo.currentBranch ? <span className="branch-chip">{repo.currentBranch}</span> : <span />}
    <div className="repo-size mono">{fmtSize(repo.sizeBytes)}</div>
    <div className={`repo-deps mono ${repo.depsSizeBytes === null ? "muted" : ""}`}>{repo.depsSizeBytes === null ? "no deps" : `deps ${fmtSize(repo.depsSizeBytes)}`}</div>
    <div className={`repo-when mono ${state === "Stale" ? "muted" : ""}`} title={repo.lastModifiedAt ?? "No modification date"}>{rel(repo.lastModifiedAt).replace(" ago", "")}</div>
    <div className="row-actions">
      <Action label="Open in editor" icon={<Code2 size={14} />} onClick={(event) => { event.stopPropagation(); action.mutate("open-vscode"); }} />
      <Action label="Open terminal" icon={<Terminal size={14} />} onClick={(event) => { event.stopPropagation(); action.mutate("open-terminal"); }} />
      <Action label="Reveal in file manager" icon={<FolderOpen size={14} />} onClick={(event) => { event.stopPropagation(); action.mutate("open-file-manager"); }} />
    </div>
  </div>;
}

function Action({ label, icon, onClick }: { label: string; icon: ReactNode; onClick: (event: MouseEvent<HTMLButtonElement>) => void }) {
  return <button type="button" className="icon-btn" aria-label={label} title={label} onClick={onClick}>{icon}</button>;
}
