import type { ScanFolderT } from "@lunor/shared";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

const FILTERS = ["all", "pinned", "stale", "dirty"] as const;
const SORTS = [
  "recently-modified",
  "recently-opened",
  "size",
  "deps-size",
  "name",
] as const;
const labels: Record<string, string> = {
  all: "All",
  pinned: "Pinned",
  stale: "Stale",
  dirty: "Dirty",
  "recently-modified": "Recently modified",
  "recently-opened": "Recently opened",
  size: "Repo size",
  "deps-size": "Dependency size",
  name: "Name",
};

export function FilterBar({
  search,
  folders: _folders,
  inputRef,
  view,
  onViewChange,
  onSearchChange,
  onFilterChange,
  onSortChange,
  onFolderChange: _onFolderChange,
}: {
  search: { q: string; filter: string; sort: string; folder: string };
  folders: ScanFolderT[];
  inputRef?: RefObject<HTMLInputElement | null>;
  view: "list" | "grid";
  onViewChange: (value: "list" | "grid") => void;
  onSearchChange: (value: string) => void;
  onFilterChange: (value: string) => void;
  onSortChange: (value: string) => void;
  onFolderChange: (value: string) => void;
}) {
  return (
    <section className="toolbar">
      <label className="search-box">
        <Search size={14} aria-hidden="true" />
        <input
          ref={inputRef}
          value={search.q}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search repos, paths, notes"
          aria-label="Search repositories"
        />
        {search.q ? (
          <button
            type="button"
            aria-label="Clear search"
            title="Clear search"
            onClick={() => onSearchChange("")}
          >
            <X size={13} />
          </button>
        ) : (
          <kbd>/</kbd>
        )}
      </label>
      <fieldset className="segmented" aria-label="Repository filters">
        {FILTERS.map((filter) => (
          <button
            key={filter}
            type="button"
            aria-pressed={search.filter === filter}
            className={search.filter === filter ? "active" : ""}
            onClick={() => onFilterChange(filter)}
          >
            {labels[filter]}
          </button>
        ))}
      </fieldset>
      <div className="toolbar-spacer" />
      <SortDropdown value={search.sort} onChange={onSortChange} />
      <fieldset className="segmented view-toggle" aria-label="Repository view">
        <button
          type="button"
          aria-label="List view"
          aria-pressed={view === "list"}
          className={view === "list" ? "active" : ""}
          onClick={() => onViewChange("list")}
        >
          <ListIcon />
        </button>
        <button
          type="button"
          aria-label="Grid view"
          aria-pressed={view === "grid"}
          className={view === "grid" ? "active" : ""}
          onClick={() => onViewChange("grid")}
        >
          <GridIcon />
        </button>
      </fieldset>
    </section>
  );
}

function SortDropdown({
  value,
  onChange,
}: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selectedIndex = Math.max(
    0,
    SORTS.indexOf(value as (typeof SORTS)[number]),
  );
  const [highlighted, setHighlighted] = useState(selectedIndex);
  const close = (restore = true) => {
    setOpen(false);
    if (restore) triggerRef.current?.focus();
  };
  const openMenu = () => {
    const next = triggerRef.current?.getBoundingClientRect();
    if (next) setRect(next);
    setHighlighted(selectedIndex);
    setOpen(true);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: close is intentionally recreated with the current trigger ref.
  useEffect(() => {
    if (!open) return;
    menuRef.current?.focus();
    const outside = (event: MouseEvent) => {
      if (
        !menuRef.current?.contains(event.target as Node) &&
        !triggerRef.current?.contains(event.target as Node)
      )
        close(false);
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const reposition = () => {
      const next = triggerRef.current?.getBoundingClientRect();
      if (next) setRect(next);
    };
    window.addEventListener("resize", reposition);
    return () => window.removeEventListener("resize", reposition);
  }, [open]);
  return (
    <div className="sort-dropdown">
      <span className="sort-prefix">Sort</span>
      <button
        ref={triggerRef}
        type="button"
        className="sort-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            open ? close() : openMenu();
          }
          if (event.key === "ArrowDown") {
            event.preventDefault();
            open
              ? setHighlighted((index) => Math.min(index + 1, SORTS.length - 1))
              : openMenu();
          }
          if (event.key === "Escape" && open) close();
        }}
      >
        <b>{labels[value] ?? labels["recently-modified"]}</b>
        <ChevronDown size={13} className={open ? "rotated" : ""} />
      </button>
      {open && rect ? (
        <div
          ref={menuRef}
          className="sort-menu"
          role="listbox"
          aria-label="Sort repositories"
          style={{
            top: rect.bottom + 6,
            left: rect.left,
            minWidth: Math.max(rect.width, 164),
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setHighlighted((index) => Math.min(index + 1, SORTS.length - 1));
            }
            if (event.key === "ArrowUp") {
              event.preventDefault();
              setHighlighted((index) => Math.max(index - 1, 0));
            }
            if (event.key === "Enter") {
              event.preventDefault();
              onChange(SORTS[highlighted] ?? SORTS[0]);
              close();
            }
            if (event.key === "Escape") close();
          }}
          tabIndex={-1}
        >
          {SORTS.map((sort, index) => (
            <button
              key={sort}
              type="button"
              role="option"
              aria-selected={sort === value}
              className={
                index === highlighted || sort === value ? "selected" : ""
              }
              onMouseEnter={() => setHighlighted(index)}
              onClick={() => {
                onChange(sort);
                close();
              }}
            >
              {labels[sort]}
              {sort === value ? <Check size={14} aria-hidden="true" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ListIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 4h10M3 8h10M3 12h10" />
    </svg>
  );
}
function GridIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z" />
    </svg>
  );
}
