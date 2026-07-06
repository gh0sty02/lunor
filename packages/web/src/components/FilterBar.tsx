import type { ScanFolderT } from "@lunor/shared";
import { FolderMultiSelect } from "./FolderMultiSelect.js";

const FILTERS = [
  "all",
  "pinned",
  "recently-opened",
  "recently-modified",
  "stale",
  "heavy",
  "cleanup-candidates",
  "archived",
  "no-remote",
  "dirty",
  "missing",
] as const;

const SORTS = [
  "recently-modified",
  "recently-opened",
  "size",
  "deps-size",
  "name",
  "least-recently-opened",
  "most-opened",
] as const;

const LABELS: Record<
  (typeof FILTERS)[number] | (typeof SORTS)[number],
  string
> = {
  all: "All",
  pinned: "Pinned",
  "recently-opened": "Recently Opened",
  "recently-modified": "Recently Modified",
  stale: "Stale",
  heavy: "Heavy",
  "cleanup-candidates": "Cleanup Candidates",
  archived: "Archived",
  "no-remote": "No Remote",
  dirty: "Dirty",
  missing: "Missing",
  size: "Size",
  "deps-size": "Deps Size",
  name: "Name",
  "least-recently-opened": "Least Recently Opened",
  "most-opened": "Most Opened",
};

export function FilterBar({
  search,
  folders,
  onSearchChange,
  onFilterChange,
  onSortChange,
  onFolderChange,
}: {
  search: {
    q: string;
    filter: string;
    sort: string;
    folder: string;
  };
  folders: ScanFolderT[];
  onSearchChange: (value: string) => void;
  onFilterChange: (value: string) => void;
  onSortChange: (value: string) => void;
  onFolderChange: (value: string) => void;
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <input
          id="repo-search"
          value={search.q}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search repos, notes, paths"
          className="w-full rounded-xl px-4 py-3 text-sm hover:border-[var(--accent)]"
          style={{
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
          }}
        />
        <div className="flex gap-3">
          <FolderMultiSelect
            folders={folders}
            value={search.folder}
            onChange={onFolderChange}
          />
          <select
            value={search.sort}
            onChange={(event) => onSortChange(event.target.value)}
            className="rounded-xl px-3 py-3 text-sm hover:border-[var(--accent)]"
            style={{
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
            }}
          >
            {SORTS.map((sort) => (
              <option key={sort} value={sort}>
                {LABELS[sort]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((filter) => {
          const active = filter === search.filter;
          return (
            <button
              key={filter}
              type="button"
              aria-pressed={active}
              onClick={() => onFilterChange(filter)}
              className="rounded-full px-3 py-1.5 text-xs font-medium hover:border-[var(--accent)]"
              style={{
                border: active
                  ? "1px solid var(--accent)"
                  : "1px solid var(--border)",
                background: active
                  ? "rgba(124, 140, 248, 0.12)"
                  : "transparent",
                color: active ? "var(--text-1)" : "var(--text-2)",
              }}
            >
              {LABELS[filter]}
            </button>
          );
        })}
      </div>
    </section>
  );
}
