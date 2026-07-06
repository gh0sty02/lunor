import type { ScanFolderT } from "@lunor/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FolderCog,
  FolderSearch,
  LoaderCircle,
  Play,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../api/client.js";
import { FolderBrowserDialog } from "./FolderBrowserDialog.js";
import { toast } from "./Toaster.js";

export function FolderManager() {
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState("");
  const [browserOpen, setBrowserOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();

  const folders = useQuery({
    queryKey: ["scan-folders"],
    queryFn: () => api<ScanFolderT[]>("/api/scan-folders"),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["scan-folders"] });
    qc.invalidateQueries({ queryKey: ["repos"] });
    qc.invalidateQueries({ queryKey: ["scan-status"] });
  };

  const add = useMutation({
    mutationFn: (folderPath: string) =>
      api("/api/scan-folders", {
        method: "POST",
        body: JSON.stringify({ path: folderPath }),
      }),
    onSuccess: () => {
      setPath("");
      invalidate();
      toast("Scan folder added.");
    },
    onError: (error) =>
      toast(
        `Could not add scan folder. ${error.message || "Check the path and try again."}`,
      ),
  });

  const startScan = useMutation({
    mutationFn: () => api("/api/scan-folders/scan-all", { method: "POST" }),
    onSuccess: () => {
      invalidate();
      toast("Scan started.");
    },
    onError: (error) => toast(`Could not start scan. ${error.message}`.trim()),
  });

  const toggle = useMutation({
    mutationFn: ({ id, isEnabled }: { id: string; isEnabled: boolean }) =>
      api(`/api/scan-folders/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ isEnabled }),
      }),
    onSuccess: (_data, variables) => {
      invalidate();
      toast(
        variables.isEnabled ? "Scan folder enabled." : "Scan folder paused.",
      );
    },
    onError: (error) => toast(error.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      api(`/api/scan-folders/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
      toast("Scan folder removed.");
    },
    onError: (error) => toast(error.message),
  });

  useEffect(() => {
    if (!open || browserOpen) return;
    const onClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open, browserOpen]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        title="Scan folders"
        className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-[13px] font-medium hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]"
        onClick={() => setOpen((value) => !value)}
      >
        <FolderCog size={15} style={{ color: "var(--text-2)" }} />
        Scan folders
      </button>
      {open ? (
        <div className="menu-surface surface-pop absolute right-0 top-full z-50 mt-2 w-[420px] rounded-[10px] bg-[var(--surface-2)] p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[13px] font-semibold">Scan folders</h2>
              <p className="mt-1 text-xs" style={{ color: "var(--text-2)" }}>
                Manage indexed roots and start a new scan.
              </p>
            </div>
            <button
              type="button"
              title="Scan now"
              className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] px-3 py-2 text-xs font-medium hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
              onClick={() => startScan.mutate()}
              disabled={startScan.isPending}
            >
              {startScan.isPending ? (
                <LoaderCircle size={13} className="animate-spin" />
              ) : (
                <Play size={13} />
              )}
              Scan now
            </button>
          </div>
          <form
            className="mt-4 space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              const next = path.trim();
              if (next) add.mutate(next);
            }}
          >
            <label
              htmlFor="scan-folder-path"
              className="text-xs font-medium"
              style={{ color: "var(--text-2)" }}
            >
              Folder path
            </label>
            <div className="flex gap-2">
              <input
                id="scan-folder-path"
                value={path}
                onChange={(event) => setPath(event.target.value)}
                placeholder="/home/you/projects"
                className="w-full rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 font-mono text-xs hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
              />
              <button
                type="button"
                title="Browse folders"
                className="inline-flex shrink-0 items-center gap-2 rounded-md border border-[var(--border)] px-3 py-2 text-sm hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
                onClick={() => setBrowserOpen(true)}
              >
                <FolderSearch size={14} />
                Browse
              </button>
              <button
                type="submit"
                title="Add folder"
                className="inline-flex shrink-0 items-center gap-2 rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-[var(--bg)] disabled:opacity-60"
                disabled={add.isPending}
              >
                {add.isPending ? (
                  <LoaderCircle size={14} className="animate-spin" />
                ) : (
                  <Plus size={14} />
                )}
                Add folder
              </button>
            </div>
          </form>
          {browserOpen ? (
            <FolderBrowserDialog
              initialPath={path.trim() || "/"}
              onClose={() => setBrowserOpen(false)}
              onSelect={(selected) => {
                setPath(selected);
                setBrowserOpen(false);
              }}
            />
          ) : null}
          <ul className="mt-4 max-h-72 divide-y divide-[var(--border)] overflow-auto rounded-[8px] border border-[var(--border)] bg-[var(--surface-1)]">
            {(folders.data ?? []).map((folder) => (
              <li
                key={folder.id}
                className="flex items-center gap-3 px-3 py-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate font-mono text-[12px]"
                    title={folder.path}
                  >
                    {folder.path}
                  </p>
                  <p className="mt-1" style={{ color: "var(--text-3)" }}>
                    {folder.repoCount} repos
                  </p>
                </div>
                <button
                  type="button"
                  className="rounded-full border px-2.5 py-1 text-[11px] font-medium"
                  style={{
                    borderColor: folder.isEnabled
                      ? "var(--accent)"
                      : "var(--border-strong)",
                    background: folder.isEnabled
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: folder.isEnabled ? "var(--text-1)" : "var(--text-2)",
                  }}
                  title={
                    folder.isEnabled
                      ? "Pause scan folder"
                      : "Enable scan folder"
                  }
                  onClick={() =>
                    toggle.mutate({
                      id: folder.id,
                      isEnabled: !folder.isEnabled,
                    })
                  }
                >
                  {folder.isEnabled ? "Enabled" : "Paused"}
                </button>
                <button
                  type="button"
                  className="shrink-0 rounded-md p-2 hover:bg-[var(--surface-3)]"
                  title="Remove scan folder"
                  onClick={() => remove.mutate(folder.id)}
                >
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
            {(folders.data ?? []).length === 0 ? (
              <li
                className="px-3 py-4 text-xs"
                style={{ color: "var(--text-2)" }}
              >
                No scan folders yet. Add a folder to start indexing repos.
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
