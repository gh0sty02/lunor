import type { ScanFolderT } from "@lunor/shared";
import { Check, ChevronDown, FolderOpen } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function FolderMultiSelect({
  folders,
  value,
  onChange,
}: {
  folders: ScanFolderT[];
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const selected = value ? value.split(",").filter(Boolean) : [];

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

  const toggle = (id: string) => {
    const next = selected.includes(id)
      ? selected.filter((existing) => existing !== id)
      : [...selected, id];
    onChange(next.join(","));
  };

  const label =
    selected.length === 0
      ? "All folders"
      : selected.length === 1
        ? "1 folder"
        : `${selected.length} folders`;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        title="Filter by scan folders"
        className="inline-flex min-w-[132px] items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-[13px] hover:border-[var(--border-strong)]"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          <FolderOpen size={14} style={{ color: "var(--text-2)" }} />
          <span className="truncate">{label}</span>
        </span>
        <ChevronDown size={13} style={{ color: "var(--text-3)" }} />
      </button>
      {open ? (
        <div className="menu-surface surface-pop absolute left-0 top-full z-50 mt-2 w-80 rounded-[10px] bg-[var(--surface-2)] p-2">
          {folders.length === 0 ? (
            <p className="p-2 text-xs" style={{ color: "var(--text-2)" }}>
              No scan folders yet. Add a folder to start indexing repos.
            </p>
          ) : (
            folders.map((folder) => {
              const isSelected = selected.includes(folder.id);
              return (
                <button
                  key={folder.id}
                  type="button"
                  title={folder.path}
                  className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-xs hover:bg-[var(--surface-3)]"
                  onClick={() => toggle(folder.id)}
                >
                  <span
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded border"
                    style={{
                      borderColor: isSelected
                        ? "var(--accent)"
                        : "var(--border-strong)",
                      background: isSelected ? "var(--accent)" : "transparent",
                    }}
                  >
                    {isSelected ? <Check size={11} color="var(--bg)" /> : null}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-mono text-[12px]">
                    {folder.path}
                  </span>
                </button>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}
