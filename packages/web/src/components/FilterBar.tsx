import type { ScanFolderT } from "@lunor/shared";
import { ChevronDown, Search, X } from "lucide-react";
import type { RefObject } from "react";

const FILTERS = ["all", "pinned", "stale", "dirty"] as const;
const SORTS = ["recently-modified", "recently-opened", "size", "deps-size", "name"] as const;
const labels: Record<string, string> = {
  all: "All", pinned: "Pinned", stale: "Stale", dirty: "Dirty",
  "recently-modified": "Recently modified", "recently-opened": "Recently opened",
  size: "Repo size", "deps-size": "Dependency size", name: "Name",
};

export function FilterBar({
  search, folders: _folders, inputRef, onSearchChange, onFilterChange, onSortChange, onFolderChange: _onFolderChange,
}: {
  search: { q: string; filter: string; sort: string; folder: string };
  folders: ScanFolderT[];
  inputRef?: RefObject<HTMLInputElement | null>;
  onSearchChange: (value: string) => void;
  onFilterChange: (value: string) => void;
  onSortChange: (value: string) => void;
  onFolderChange: (value: string) => void;
}) {
  return <section className="toolbar">
    <label className="search-box">
      <Search size={14} aria-hidden="true" />
      <input ref={inputRef} value={search.q} onChange={(event) => onSearchChange(event.target.value)} placeholder="Search repos, paths, notes" aria-label="Search repositories" />
      {search.q ? <button type="button" aria-label="Clear search" title="Clear search" onClick={() => onSearchChange("")}><X size={13} /></button> : <kbd>/</kbd>}
    </label>
    <div className="segmented" role="group" aria-label="Repository filters">
      {FILTERS.map((filter) => <button key={filter} type="button" aria-pressed={search.filter === filter} className={search.filter === filter ? "active" : ""} onClick={() => onFilterChange(filter)}>{labels[filter]}</button>)}
    </div>
    <label className="sort-control">Sort <select value={search.sort} onChange={(event) => onSortChange(event.target.value)} aria-label="Sort repositories">{SORTS.map((sort) => <option key={sort} value={sort}>{labels[sort]}</option>)}</select><ChevronDown size={13} aria-hidden="true" /></label>
  </section>;
}
