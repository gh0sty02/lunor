import type { RepoT, ScanFolderT } from "@lunor/shared";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { api } from "../api/client.js";
import { AppHeader } from "../components/AppHeader.js";
import { FilterBar } from "../components/FilterBar.js";
import { RepoCard } from "../components/RepoCard.js";
import { RepoList } from "../components/RepoList.js";
import { ScanStrip } from "../components/ScanStrip.js";
import { SidePanel } from "../components/SidePanel.js";

export function Dashboard() {
  const search = useSearch({ from: "/" });
  const navigate = useNavigate({ from: "/" });
  const [searchInput, setSearchInput] = useState(search.q);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [view, setView] = useState<"list" | "grid">(
    localStorage.getItem("lunor-view") === "list" ? "list" : "grid",
  );
  const searchRef = useRef<HTMLInputElement>(null);
  const folders = useQuery({
    queryKey: ["scan-folders"],
    queryFn: () => api<ScanFolderT[]>("/api/scan-folders"),
  });
  const repos = useQuery({
    queryKey: ["repos", search.q, search.filter, search.sort, search.folder],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search.q) params.set("q", search.q);
      if (search.filter) params.set("filter", search.filter);
      if (search.sort) params.set("sort", search.sort);
      if (search.folder) params.set("folder", search.folder);
      return api<RepoT[]>(`/api/repos?${params.toString()}`);
    },
    refetchInterval: 2000,
  });
  const pinned = useQuery({
    queryKey: ["repos", "section", "pinned"],
    queryFn: () => api<RepoT[]>("/api/repos?filter=pinned"),
  });
  const modified = useQuery({
    queryKey: ["repos", "section", "recently-modified"],
    queryFn: () => api<RepoT[]>("/api/repos?filter=recently-modified"),
  });
  const opened = useQuery({
    queryKey: ["repos", "section", "recently-opened"],
    queryFn: () =>
      api<RepoT[]>("/api/repos?filter=recently-opened&sort=recently-opened"),
  });
  const cleanup = useQuery({
    queryKey: ["repos", "section", "cleanup-candidates"],
    queryFn: () =>
      api<RepoT[]>("/api/repos?filter=cleanup-candidates&sort=deps-size"),
  });

  useEffect(() => {
    setSearchInput(search.q);
  }, [search.q]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (searchInput !== search.q) {
        navigate({
          search: (current) => ({ ...current, q: searchInput }),
        });
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [navigate, search.q, searchInput]);

  useEffect(() => {
    localStorage.setItem("lunor-view", view);
  }, [view]);

  const list = repos.data ?? [];

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName.toLowerCase();
      if (event.key === "/" && tag !== "input" && tag !== "textarea") {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (event.key === "Escape" && search.repo) {
        navigate({ search: (current) => ({ ...current, repo: "" }) });
        return;
      }
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        search.repo
      ) {
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSelectedIndex((current) =>
          Math.min(current + 1, Math.max(list.length - 1, 0)),
        );
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSelectedIndex((current) => Math.max(current - 1, 0));
      }
      if (event.key === "Enter" && list[selectedIndex]) {
        navigate({
          search: (current) => ({
            ...current,
            repo: list[selectedIndex]?.id ?? "",
          }),
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [list, navigate, search.repo, selectedIndex]);

  const repoMap = new Map<string, RepoT>();
  for (const repo of list) repoMap.set(repo.id, repo);
  for (const repo of pinned.data ?? []) repoMap.set(repo.id, repo);
  for (const repo of modified.data ?? []) repoMap.set(repo.id, repo);
  for (const repo of opened.data ?? []) repoMap.set(repo.id, repo);
  for (const repo of cleanup.data ?? []) repoMap.set(repo.id, repo);

  const currentRepo = search.repo ? (repoMap.get(search.repo) ?? null) : null;
  const renderSection = (title: string, items: RepoT[] | undefined) => {
    if (!items || items.length === 0) return null;
    return (
      <section className="space-y-4">
        <h2
          className="text-sm font-semibold uppercase tracking-[0.22em]"
          style={{ color: "var(--text-2)" }}
        >
          {title}
        </h2>
        <div className="fade-scroll flex gap-4 overflow-x-auto pb-2">
          {items.map((repo) => (
            <RepoCard key={repo.id} repo={repo} from="/" />
          ))}
        </div>
      </section>
    );
  };

  return (
    <main className="min-h-screen pb-12">
      <AppHeader
        title="Dashboard"
        action={
          <button
            type="button"
            onClick={() =>
              api("/api/scan-folders/scan-all", { method: "POST" })
            }
            className="rounded-xl px-4 py-2 text-sm font-medium hover:opacity-90"
            style={{ background: "var(--accent)", color: "var(--bg)" }}
          >
            Scan All
          </button>
        }
      />
      <ScanStrip />
      <section className="mx-auto max-w-[1400px] space-y-10 px-6 py-6">
        <FilterBar
          search={{
            q: searchInput,
            filter: search.filter,
            sort: search.sort,
            folder: search.folder,
          }}
          folders={folders.data ?? []}
          onSearchChange={setSearchInput}
          onFilterChange={(filter) =>
            navigate({ search: (current) => ({ ...current, filter }) })
          }
          onSortChange={(sort) =>
            navigate({ search: (current) => ({ ...current, sort }) })
          }
          onFolderChange={(folder) =>
            navigate({ search: (current) => ({ ...current, folder }) })
          }
        />
        {renderSection("Pinned", pinned.data)}
        {renderSection("Recently Modified", modified.data)}
        {renderSection("Recently Opened", opened.data)}
        {renderSection("Cleanup Candidates", cleanup.data)}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2
              className="text-sm font-semibold uppercase tracking-[0.22em]"
              style={{ color: "var(--text-2)" }}
            >
              All Repos
            </h2>
            <button
              type="button"
              className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm hover:border-[var(--border-strong)]"
              onClick={() =>
                setView((current) => (current === "list" ? "grid" : "list"))
              }
            >
              {view === "list" ? "Grid view" : "List view"}
            </button>
          </div>
          {list.length === 0 ? (
            <p
              className="rounded-2xl p-8 text-center"
              style={{ color: "var(--text-2)", background: "var(--surface-1)" }}
            >
              Nothing matches. Try clearing filters or search.
            </p>
          ) : view === "list" ? (
            <RepoList
              repos={list}
              selectedIndex={selectedIndex}
              onSelectIndex={setSelectedIndex}
              onOpenRepo={(repoId) =>
                navigate({
                  search: (current) => ({ ...current, repo: repoId }),
                })
              }
            />
          ) : (
            <div
              className="grid gap-4"
              style={{
                gridTemplateColumns:
                  "repeat(auto-fill, minmax(288px, max-content))",
              }}
            >
              {list.map((repo) => (
                <RepoCard key={repo.id} repo={repo} from="/" />
              ))}
            </div>
          )}
        </section>
      </section>
      {search.repo ? (
        <SidePanel
          repo={currentRepo}
          repoId={search.repo}
          onClose={() =>
            navigate({ search: (current) => ({ ...current, repo: "" }) })
          }
          onClearSelection={() =>
            navigate({ search: (current) => ({ ...current, repo: "" }) })
          }
        />
      ) : null}
    </main>
  );
}
