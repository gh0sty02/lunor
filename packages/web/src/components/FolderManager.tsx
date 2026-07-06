import type { ScanFolderT } from "@lunor/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderPlus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../api/client.js";
import { toast } from "./Toaster.js";

export function FolderManager() {
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();

  const folders = useQuery({
    queryKey: ["scan-folders"],
    queryFn: () => api<ScanFolderT[]>("/api/scan-folders"),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["scan-folders"] });
    qc.invalidateQueries({ queryKey: ["repos"] });
  };

  const add = useMutation({
    mutationFn: (p: string) =>
      api("/api/scan-folders", {
        method: "POST",
        body: JSON.stringify({ path: p }),
      }),
    onSuccess: () => {
      setPath("");
      invalidate();
      toast("Folder added.");
    },
    onError: (error) => toast(error.message),
  });

  const toggle = useMutation({
    mutationFn: ({ id, isEnabled }: { id: string; isEnabled: boolean }) =>
      api(`/api/scan-folders/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ isEnabled }),
      }),
    onSuccess: invalidate,
    onError: (error) => toast(error.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      api(`/api/scan-folders/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
      toast("Folder removed.");
    },
    onError: (error) => toast(error.message),
  });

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
        className="flex items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm hover:border-[var(--border-strong)]"
        onClick={() => setOpen((v) => !v)}
      >
        <FolderPlus size={15} />
        Add Folder
      </button>
      {open ? (
        <div
          className="absolute right-0 top-full z-50 mt-2 w-96 rounded-2xl p-4"
          style={{
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
            boxShadow: "0 20px 60px rgba(0,0,0,0.5)",
          }}
        >
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (path.trim()) add.mutate(path.trim());
            }}
          >
            <input
              value={path}
              onChange={(event) => setPath(event.target.value)}
              placeholder="/home/you/projects"
              className="w-full rounded-lg px-3 py-2 font-mono text-xs hover:border-[var(--border-strong)]"
              style={{
                background: "var(--surface-1)",
                border: "1px solid var(--border)",
              }}
            />
            <button
              type="submit"
              className="shrink-0 rounded-lg px-3 py-2 text-sm font-medium hover:opacity-90"
              style={{ background: "var(--accent)", color: "var(--bg)" }}
              disabled={add.isPending}
            >
              Add
            </button>
          </form>
          <ul className="mt-3 max-h-64 space-y-2 overflow-auto">
            {(folders.data ?? []).map((folder) => (
              <li
                key={folder.id}
                className="flex items-center gap-2 rounded-lg p-2 text-xs"
                style={{ background: "var(--surface-1)" }}
              >
                <span
                  className="min-w-0 flex-1 truncate font-mono"
                  title={folder.path}
                >
                  {folder.path}
                </span>
                <button
                  type="button"
                  className="shrink-0 rounded px-2 py-1"
                  style={{
                    color: folder.isEnabled ? "var(--ok)" : "var(--text-3)",
                  }}
                  title={folder.isEnabled ? "Disable" : "Enable"}
                  onClick={() =>
                    toggle.mutate({
                      id: folder.id,
                      isEnabled: !folder.isEnabled,
                    })
                  }
                >
                  {folder.isEnabled ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  className="shrink-0 rounded p-1 hover:bg-[var(--surface-3)]"
                  title="Remove folder"
                  onClick={() => remove.mutate(folder.id)}
                >
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
            {(folders.data ?? []).length === 0 ? (
              <li className="p-2 text-xs" style={{ color: "var(--text-2)" }}>
                No scan folders yet.
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
