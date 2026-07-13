import type { RepoT, ScanFolderT } from "@lunor/shared";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { api } from "../api/client.js";
import { AppHeader } from "../components/AppHeader.js";
import { FilterBar } from "../components/FilterBar.js";
import { RepoList } from "../components/RepoList.js";
import { SidePanel } from "../components/SidePanel.js";
import { fmtSize } from "../lib/format.js";

export function Dashboard() {
  const search = useSearch({ from: "/" });
  const navigate = useNavigate({ from: "/" });
  const [searchInput, setSearchInput] = useState(search.q);
  const searchRef = useRef<HTMLInputElement>(null);
  const folders = useQuery({ queryKey: ["scan-folders"], queryFn: () => api<ScanFolderT[]>("/api/scan-folders") });
  const repos = useQuery({
    queryKey: ["repos", search.q, search.filter, search.sort, search.folder],
    queryFn: () => api<RepoT[]>(`/api/repos?${new URLSearchParams({ ...(search.q ? { q: search.q } : {}), filter: search.filter, sort: search.sort, ...(search.folder ? { folder: search.folder } : {}) }).toString()}`),
    refetchInterval: 2000,
  });
  const pinned = useQuery({ queryKey: ["repos", "section", "pinned"], queryFn: () => api<RepoT[]>("/api/repos?filter=pinned") });

  useEffect(() => setSearchInput(search.q), [search.q]);
  useEffect(() => { const timer = window.setTimeout(() => { if (searchInput !== search.q) navigate({ search: (current) => ({ ...current, q: searchInput || undefined }) }); }, 180); return () => window.clearTimeout(timer); }, [navigate, search.q, searchInput]);
  useEffect(() => { const handler = (event: KeyboardEvent) => { if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes((event.target as HTMLElement)?.tagName)) { event.preventDefault(); searchRef.current?.focus(); } }; window.addEventListener("keydown", handler); return () => window.removeEventListener("keydown", handler); }, []);

  const list = repos.data ?? [];
  const currentRepo = search.repo ? list.find((repo) => repo.id === search.repo) ?? null : null;
  return <main className="app-shell">
    <AppHeader />
    <section className="dashboard-content">
      <FilterBar inputRef={searchRef} search={{ q: searchInput, filter: search.filter, sort: search.sort, folder: search.folder }} folders={folders.data ?? []} onSearchChange={setSearchInput} onFilterChange={(filter) => navigate({ search: (current) => ({ ...current, filter: filter === "all" ? undefined : filter }) })} onSortChange={(sort) => navigate({ search: (current) => ({ ...current, sort: sort === "recently-modified" ? undefined : sort, sortDir: undefined }) })} onFolderChange={() => undefined} />
      <PinnedStrip repos={pinned.data ?? []} />
      {list.length === 0 ? <p className="empty-state">Nothing matches. Clear a filter or search for a different repo.</p> : <RepoList repos={list} lastScan={folders.data?.map((folder) => folder.lastScannedAt).filter((value): value is string => Boolean(value)).sort().at(-1)} onOpenRepo={(repoId) => navigate({ search: (current) => ({ ...current, repo: repoId }) })} />}
    </section>
    {search.repo ? <SidePanel repo={currentRepo} repoId={search.repo} onClose={() => navigate({ search: (current) => ({ ...current, repo: undefined }) })} onClearSelection={() => navigate({ search: (current) => ({ ...current, repo: undefined }) })} /> : null}
  </main>;
}

function PinnedStrip({ repos }: { repos: RepoT[] }) {
  if (!repos.length) return null;
  return <section className="pinned-section"><div className="strip-label">Pinned <span>{repos.length}</span></div><div className="pinned-strip">{repos.map((repo) => <div className="pin-card" key={repo.id}><span className={`status-dot ${repo.gitStatus === "dirty" ? "dirty" : "active"}`} aria-label={repo.gitStatus === "dirty" ? "Dirty" : "Active"} /><span className="pin-name">{repo.name}</span><span className="pin-path">{repo.path}</span><span className="pin-size mono">{fmtSize(repo.sizeBytes)}</span></div>)}</div></section>;
}
