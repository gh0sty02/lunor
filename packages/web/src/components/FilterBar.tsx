import type { ScanFolderT } from "@lunor/shared";
import {
  AlertTriangle,
  Archive,
  ChevronDown,
  Clock,
  Flame,
  GitBranch,
  HardDrive,
  LayoutGrid,
  Link2Off,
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

const PRIMARY_FILTERS = ["all", "pinned", "stale"] as const;

const ICONS: Record<
  (typeof FILTERS)[number],
  ComponentType<{ size?: number }>
> = {
  all: LayoutGrid,
  pinned: Star,
  "recently-opened": Clock,
  "recently-modified": Clock,
  stale: Flame,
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
        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
        style={{
          border: activeIsOverflow
            ? "1px solid var(--accent)"
            : "1px solid var(--border)",
          background: activeIsOverflow ? "var(--accent-soft)" : "transparent",
          color: activeIsOverflow ? "var(--text-1)" : "var(--text-2)",
        }}
        onClick={() => setOpen((v) => !v)}
      >
        {activeIsOverflow
          ? LABELS[active as keyof typeof LABELS]
          : "More filters"}
        <ChevronDown size={13} />
      </button>
      {open ? (
        <div
          className="absolute left-0 top-full z-50 mt-2 w-56 rounded-xl p-1"
          style={{
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
            boxShadow: "0 20px 60px rgba(0,0,0,0.5)",
          }}
        >
          {filters.map((filter) => {
            const Icon = ICONS[filter as keyof typeof ICONS];
            return (
              <button
                key={filter}
                type="button"
                className="flex w-full items-center gap-2 rounded-lg p-2 text-left text-xs hover:bg-[var(--surface-3)]"
                style={{
                  color: filter === active ? "var(--accent)" : "var(--text-1)",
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
    <section className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative w-full">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: "var(--text-3)" }}
          />
          <input
            id="repo-search"
            value={search.q}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search repos, notes, paths"
            className="w-full rounded-xl py-3 pl-10 pr-9 text-sm hover:border-[var(--border-strong)]"
            style={{
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
            }}
          />
          {search.q ? (
            <button
              type="button"
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 hover:bg-[var(--surface-3)]"
              onClick={() => onSearchChange("")}
            >
              <X size={14} style={{ color: "var(--text-2)" }} />
            </button>
          ) : null}
        </div>
        <div className="flex gap-3">
          <FolderMultiSelect
            folders={folders}
            value={search.folder}
            onChange={onFolderChange}
          />
          <select
            value={search.sort}
            onChange={(event) => onSortChange(event.target.value)}
            className="rounded-xl px-3 py-3 text-sm hover:border-[var(--border-strong)]"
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
      <div className="flex flex-wrap items-center gap-2">
        {PRIMARY_FILTERS.map((filter) => {
          const Icon = ICONS[filter];
          const active = filter === search.filter;
          return (
            <button
              key={filter}
              type="button"
              aria-pressed={active}
              onClick={() => onFilterChange(filter)}
              className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
              style={{
                border: active
                  ? "1px solid var(--accent)"
                  : "1px solid var(--border)",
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
