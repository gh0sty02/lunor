import type { RepoT, ScanFolderT } from "@lunor/shared";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/client.js";
import { AppHeader } from "../components/AppHeader.js";
import { FilterBar } from "../components/FilterBar.js";
import { RepoCard } from "../components/RepoCard.js";
import { RepoList } from "../components/RepoList.js";
import { ScanStrip } from "../components/ScanStrip.js";
import { SidePanel } from "../components/SidePanel.js";

const PREVIEW_LIMIT = 4;

const DEFAULT_SORT_DIRECTIONS: Record<string, "asc" | "desc"> = {
  name: "asc",
  size: "desc",
  "deps-size": "desc",
  "recently-modified": "desc",
  "recently-opened": "desc",
  "least-recently-opened": "asc",
  "most-opened": "desc",
};

function normalizeSort(sort: string, sortDir: string) {
  if (sort === "name-desc") return { sort: "name", direction: "desc" as const };
  if (sort === "size-asc") return { sort: "size", direction: "asc" as const };
  if (sort === "deps-size-asc") {
    return { sort: "deps-size", direction: "asc" as const };
  }

  const direction = sortDir === "asc" || sortDir === "desc" ? sortDir : null;
  return {
    sort,
    direction: direction ?? DEFAULT_SORT_DIRECTIONS[sort] ?? "desc",
  };
}

export function Dashboard() {
  const search = useSearch({ from: "/" });
  const navigate = useNavigate({ from: "/" });
  const [searchInput, setSearchInput] = useState(search.q);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [view, setView] = useState<"list" | "grid">(
    localStorage.getItem("lunor-view") === "grid" ? "grid" : "list",
  );
  const activeSort = normalizeSort(search.sort, search.sortDir);
  const searchRef = useRef<HTMLInputElement>(null);
  const folders = useQuery({
    queryKey: ["scan-folders"],
    queryFn: () => api<ScanFolderT[]>("/api/scan-folders"),
  });
  const repos = useQuery({
    queryKey: [
      "repos",
      search.q,
      search.filter,
      activeSort.sort,
      search.folder,
    ],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search.q) params.set("q", search.q);
      if (search.filter) params.set("filter", search.filter);
      if (activeSort.sort) params.set("sort", activeSort.sort);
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
        startTransition(() => {
          navigate({
            search: (current) => ({ ...current, q: searchInput }),
          });
        });
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [navigate, search.q, searchInput]);

  useEffect(() => {
    localStorage.setItem("lunor-view", view);
  }, [view]);

  const list = useMemo(() => {
    const rows = repos.data ?? [];
    const defaultDirection =
      DEFAULT_SORT_DIRECTIONS[activeSort.sort] ?? activeSort.direction;
    if (activeSort.direction === defaultDirection) return rows;
    return [...rows].reverse();
  }, [activeSort.direction, activeSort.sort, repos.data]);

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
  return (
    <main className="min-h-screen pb-12">
      <AppHeader title="Dashboard" />
      <ScanStrip />
      <section className="mx-auto max-w-[1400px] space-y-8 px-6 py-6">
        <FilterBar
          search={{
            q: searchInput,
            filter: search.filter,
            sort: activeSort.sort,
            folder: search.folder,
          }}
          folders={folders.data ?? []}
          onSearchChange={setSearchInput}
          onFilterChange={(filter) =>
            navigate({ search: (current) => ({ ...current, filter }) })
          }
          onSortChange={(sort) =>
            navigate({
              search: (current) => ({
                ...current,
                sort,
                sortDir: DEFAULT_SORT_DIRECTIONS[sort] ?? "desc",
              }),
            })
          }
          onFolderChange={(folder) =>
            navigate({ search: (current) => ({ ...current, folder }) })
          }
        />
        <PreviewSection
          title="Pinned"
          items={pinned.data}
          actionLabel="Show pinned"
          onShowMore={() =>
            navigate({
              search: (current) => ({ ...current, filter: "pinned" }),
            })
          }
        />
        <PreviewSection
          title="Recently modified"
          items={modified.data}
          actionLabel="Show all modified"
          onShowMore={() =>
            navigate({
              search: (current) => ({
                ...current,
                filter: "recently-modified",
                sort: "recently-modified",
              }),
            })
          }
        />
        <PreviewSection
          title="Recently opened"
          items={opened.data}
          actionLabel="Show all opened"
          onShowMore={() =>
            navigate({
              search: (current) => ({
                ...current,
                filter: "recently-opened",
                sort: "recently-opened",
              }),
            })
          }
        />
        <PreviewSection
          title="Cleanup candidates"
          items={cleanup.data}
          actionLabel="Review cleanup"
          onShowMore={() => navigate({ to: "/cleanup", search: { repo: "" } })}
        />
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-[13px] font-semibold leading-5">All repos</h2>
              <p className="mt-1 text-xs" style={{ color: "var(--text-2)" }}>
                Search, scan, and repo state stay in one place.
              </p>
            </div>
            <button
              type="button"
              title={view === "list" ? "Grid view" : "List view"}
              className="rounded-md border border-[var(--border)] px-3 py-2 text-[13px] hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]"
              onClick={() =>
                setView((current) => (current === "list" ? "grid" : "list"))
              }
            >
              {view === "list" ? "Grid view" : "List view"}
            </button>
          </div>
          {list.length === 0 ? (
            <p
              className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-1)] p-8 text-center text-sm"
              style={{ color: "var(--text-2)" }}
            >
              Nothing matches. Clear a filter or search for a different repo.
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
              sort={activeSort.sort}
              sortDirection={activeSort.direction}
              onSortChange={(sort, direction) =>
                navigate({
                  search: (current) => ({
                    ...current,
                    sort,
                    sortDir: direction,
                  }),
                  resetScroll: false,
                })
              }
            />
          ) : (
            <motion.div
              layout
              className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-3"
            >
              {list.map((repo) => (
                <RepoCard key={repo.id} repo={repo} from="/" />
              ))}
            </motion.div>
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

function PreviewSection({
  title,
  items,
  note,
  actionLabel,
  onShowMore,
}: {
  title: string;
  items: RepoT[] | undefined;
  note?: string;
  actionLabel?: string;
  onShowMore?: () => void;
}) {
  if (!items || items.length === 0) return null;
  const visibleItems = items.slice(0, PREVIEW_LIMIT);
  const hasMore = items.length > PREVIEW_LIMIT && actionLabel && onShowMore;

  return (
    <motion.section
      layout
      className="space-y-3"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-semibold leading-5">{title}</h2>
          {note ? (
            <p className="mt-1 text-xs" style={{ color: "var(--text-2)" }}>
              {note}
            </p>
          ) : null}
        </div>
        {items.length > PREVIEW_LIMIT ? (
          <span className="text-xs" style={{ color: "var(--text-3)" }}>
            {items.length} repos
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-3">
        {visibleItems.map((repo) => (
          <RepoCard key={repo.id} repo={repo} from="/" />
        ))}
        {hasMore ? (
          <button
            type="button"
            title={actionLabel}
            className="motion-press flex min-h-[188px] items-center justify-center rounded-[8px] border border-dashed border-[var(--border-strong)] bg-[var(--surface-1)] px-4 text-sm font-medium hover:bg-[var(--surface-2)]"
            style={{ color: "var(--text-2)" }}
            onClick={onShowMore}
          >
            {actionLabel}
          </button>
        ) : null}
      </div>
    </motion.section>
  );
}
