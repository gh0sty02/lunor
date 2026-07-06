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
        className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:border-[var(--border-strong)]"
        style={{
          background: "var(--surface-2)",
          border: "1px solid var(--border)",
        }}
        onClick={() => setOpen((v) => !v)}
      >
        <FolderOpen size={15} style={{ color: "var(--text-2)" }} />
        {label}
        <ChevronDown size={14} style={{ color: "var(--text-2)" }} />
      </button>
      {open ? (
        <div
          className="absolute left-0 top-full z-50 mt-2 w-72 rounded-xl p-2"
          style={{
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
            boxShadow: "0 20px 60px rgba(0,0,0,0.5)",
          }}
        >
          {folders.length === 0 ? (
            <p className="p-2 text-xs" style={{ color: "var(--text-2)" }}>
              No scan folders yet.
            </p>
          ) : (
            folders.map((folder) => (
              <button
                key={folder.id}
                type="button"
                className="flex w-full items-center gap-2 rounded-lg p-2 text-left text-xs hover:bg-[var(--surface-3)]"
                onClick={() => toggle(folder.id)}
              >
                <span
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded border"
                  style={{
                    borderColor: selected.includes(folder.id)
                      ? "var(--accent)"
                      : "var(--border-strong)",
                    background: selected.includes(folder.id)
                      ? "var(--accent)"
                      : "transparent",
                  }}
                >
                  {selected.includes(folder.id) ? (
                    <Check size={11} color="var(--bg)" />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1 truncate font-mono">
                  {folder.path}
                </span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
