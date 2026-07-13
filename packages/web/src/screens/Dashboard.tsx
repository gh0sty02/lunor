import type { RepoT, ScanFolderT } from "@lunor/shared";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { api } from "../api/client.js";
import { AnimatedSize } from "../components/AnimatedMetric.js";
import { AppHeader } from "../components/AppHeader.js";
import { FilterBar } from "../components/FilterBar.js";
import { RepoGrid, RepoList } from "../components/RepoList.js";
import { ScanStrip } from "../components/ScanStrip.js";
import { SidePanel } from "../components/SidePanel.js";
import { fmtSize } from "../lib/format.js";

export function Dashboard() {
  const search = useSearch({ from: "/" });
  const navigate = useNavigate({ from: "/" });
  const [searchInput, setSearchInput] = useState(search.q);
  const [view, setView] = useState<"list" | "grid">(() =>
    localStorage.getItem("lunor-view") === "grid" ? "grid" : "list",
  );
  const [origin, setOrigin] = useState<HTMLElement | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const folders = useQuery({
    queryKey: ["scan-folders"],
    queryFn: () => api<ScanFolderT[]>("/api/scan-folders"),
  });
  const repos = useQuery({
    queryKey: ["repos", search.q, search.filter, search.sort, search.folder],
    queryFn: () =>
      api<RepoT[]>(
        `/api/repos?${new URLSearchParams({ ...(search.q ? { q: search.q } : {}), filter: search.filter, sort: search.sort, ...(search.folder ? { folder: search.folder } : {}) }).toString()}`,
      ),
    refetchInterval: 2000,
  });
  const pinned = useQuery({
    queryKey: ["repos", "section", "pinned"],
    queryFn: () => api<RepoT[]>("/api/repos?filter=pinned"),
  });

  useEffect(() => setSearchInput(search.q), [search.q]);
  useEffect(() => {
    localStorage.setItem("lunor-view", view);
  }, [view]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (searchInput !== search.q)
        navigate({
          search: (current) => ({ ...current, q: searchInput || undefined }),
        });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [navigate, search.q, searchInput]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (
        event.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          (event.target as HTMLElement)?.tagName,
        )
      ) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const list = repos.data ?? [];
  const currentRepo = search.repo
    ? (list.find((repo) => repo.id === search.repo) ?? null)
    : null;
  return (
    <main className="app-shell">
      <AppHeader />
      <ScanStrip />
      <section className="dashboard-content">
        <FilterBar
          inputRef={searchRef}
          view={view}
          onViewChange={setView}
          search={{
            q: searchInput,
            filter: search.filter,
            sort: search.sort,
            folder: search.folder,
          }}
          folders={folders.data ?? []}
          onSearchChange={setSearchInput}
          onFilterChange={(filter) =>
            navigate({
              search: (current) => ({
                ...current,
                filter: filter === "all" ? undefined : filter,
              }),
            })
          }
          onSortChange={(sort) =>
            navigate({
              search: (current) => ({
                ...current,
                sort: sort === "recently-modified" ? undefined : sort,
                sortDir: undefined,
              }),
            })
          }
          onFolderChange={() => undefined}
        />
        <PinnedStrip
          repos={pinned.data ?? []}
          onOpen={(repoId, trigger) => {
            setOrigin(trigger);
            navigate({ search: (current) => ({ ...current, repo: repoId }) });
          }}
        />
        {list.length === 0 ? (
          <p className="empty-state">
            Nothing matches. Clear a filter or search for a different repo.
          </p>
        ) : view === "list" ? (
          <RepoList
            repos={list}
            lastScan={folders.data
              ?.map((folder) => folder.lastScannedAt)
              .filter((value): value is string => Boolean(value))
              .sort()
              .at(-1)}
            onOpenRepo={(repoId, trigger) => {
              setOrigin(trigger ?? null);
              navigate({ search: (current) => ({ ...current, repo: repoId }) });
            }}
          />
        ) : (
          <RepoGrid
            repos={list}
            onOpenRepo={(repoId, trigger) => {
              setOrigin(trigger ?? null);
              navigate({ search: (current) => ({ ...current, repo: repoId }) });
            }}
          />
        )}
      </section>
      {search.repo ? (
        <SidePanel
          repo={currentRepo}
          repoId={search.repo}
          restoreFocus={origin}
          onClose={() => {
            navigate({
              search: (current) => ({ ...current, repo: undefined }),
            });
            setOrigin(null);
          }}
          onClearSelection={() => {
            navigate({
              search: (current) => ({ ...current, repo: undefined }),
            });
            setOrigin(null);
          }}
        />
      ) : null}
    </main>
  );
}

function PinnedStrip({
  repos,
  onOpen,
}: { repos: RepoT[]; onOpen: (repoId: string, trigger: HTMLElement) => void }) {
  if (!repos.length) return null;
  return (
    <section className="pinned-section">
      <div className="strip-label">
        Pinned <span>{repos.length}</span>
      </div>
      <div className="pinned-strip">
        {repos.map((repo) => (
          <div
            className="pin-card"
            key={repo.id}
            role="button"
            tabIndex={0}
            aria-label={`Open details for ${repo.name}`}
            onClick={(event) => onOpen(repo.id, event.currentTarget)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onOpen(repo.id, event.currentTarget);
              }
            }}
          >
            <span
              className={`status-dot ${repo.gitStatus === "dirty" ? "dirty" : "active"}`}
              aria-label={repo.gitStatus === "dirty" ? "Dirty" : "Active"}
            />
            <span className="pin-name">{repo.name}</span>
            <span className="pin-path">{repo.path}</span>
            <span className="pin-size mono">
              <AnimatedSize value={repo.sizeBytes} />
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
