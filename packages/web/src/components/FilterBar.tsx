import type { ScanFolderT } from "@lunor/shared";
import {
  AlertTriangle,
  Archive,
  ChevronDown,
  Clock3,
  GitBranch,
  HardDrive,
  LayoutGrid,
  Link2Off,
  Moon,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type { ComponentType } from "react";
import { useEffect, useRef, useState } from "react";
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
  "recently-opened": "Recently opened",
  "recently-modified": "Recently modified",
  stale: "Stale",
  heavy: "Heavy",
  "cleanup-candidates": "Cleanup candidates",
  archived: "Archived",
  "no-remote": "No remote",
  dirty: "Dirty",
  missing: "Missing",
  size: "Repo size",
  "deps-size": "Dependency size",
  name: "Name",
  "least-recently-opened": "Least opened",
  "most-opened": "Most opened",
};

const PRIMARY_FILTERS = ["all", "pinned", "stale"] as const;

const ICONS: Record<
  (typeof FILTERS)[number],
  ComponentType<{ size?: number }>
> = {
  all: LayoutGrid,
  pinned: Star,
  "recently-opened": Clock3,
  "recently-modified": Clock3,
  stale: Moon,
  heavy: HardDrive,
  "cleanup-candidates": Trash2,
  archived: Archive,
  "no-remote": Link2Off,
  dirty: GitBranch,
  missing: AlertTriangle,
};

function FilterOverflow({
  filters,
  active,
  onChange,
}: {
  filters: readonly string[];
  active: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeIsOverflow = filters.includes(active);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        title={
          activeIsOverflow
            ? LABELS[active as keyof typeof LABELS]
            : "More filters"
        }
        className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium"
        style={{
          borderColor: activeIsOverflow ? "var(--accent)" : "var(--border)",
          background: activeIsOverflow ? "var(--accent-soft)" : "transparent",
          color: activeIsOverflow ? "var(--text-1)" : "var(--text-2)",
        }}
        onClick={() => setOpen((value) => !value)}
      >
        {activeIsOverflow ? LABELS[active as keyof typeof LABELS] : "More"}
        <ChevronDown size={13} />
      </button>
      {open ? (
        <div className="menu-surface surface-pop absolute left-0 top-full z-20 mt-2 w-56 rounded-[10px] bg-[var(--surface-2)] p-1">
          {filters.map((filter) => {
            const Icon = ICONS[filter as keyof typeof ICONS];
            return (
              <button
                key={filter}
                type="button"
                title={LABELS[filter as keyof typeof LABELS]}
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs hover:bg-[var(--surface-3)]"
                style={{
                  color: filter === active ? "var(--text-1)" : "var(--text-2)",
                }}
                onClick={() => {
                  onChange(filter);
                  setOpen(false);
                }}
              >
                <Icon size={13} />
                {LABELS[filter as keyof typeof LABELS]}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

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
    <section className="space-y-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: "var(--text-3)" }}
          />
          <input
            id="repo-search"
            value={search.q}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search repos, paths, notes"
            className="w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] py-2.5 pl-10 pr-9 text-[13px] hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
          />
          {search.q ? (
            <button
              type="button"
              aria-label="Clear search"
              title="Clear search"
              className="absolute right-2 top-1/2 rounded p-1 -translate-y-1/2 hover:bg-[var(--surface-3)]"
              onClick={() => onSearchChange("")}
            >
              <X size={14} style={{ color: "var(--text-2)" }} />
            </button>
          ) : null}
        </div>
        <div className="flex gap-2">
          <FolderMultiSelect
            folders={folders}
            value={search.folder}
            onChange={onFolderChange}
          />
          <select
            value={search.sort}
            onChange={(event) => onSortChange(event.target.value)}
            className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-[13px] hover:border-[var(--border-strong)]"
          >
            {SORTS.map((sort) => (
              <option key={sort} value={sort}>
                {LABELS[sort]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {PRIMARY_FILTERS.map((filter) => {
          const Icon = ICONS[filter];
          const active = filter === search.filter;
          return (
            <button
              key={filter}
              type="button"
              aria-pressed={active}
              title={LABELS[filter]}
              onClick={() => onFilterChange(filter)}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium"
              style={{
                borderColor: active ? "var(--accent)" : "var(--border)",
                background: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--text-1)" : "var(--text-2)",
              }}
            >
              <Icon size={13} />
              {LABELS[filter]}
            </button>
          );
        })}
        <FilterOverflow
          filters={FILTERS.filter(
            (filter) => !PRIMARY_FILTERS.includes(filter as never),
          )}
          active={search.filter}
          onChange={onFilterChange}
        />
      </div>
    </section>
  );
}
