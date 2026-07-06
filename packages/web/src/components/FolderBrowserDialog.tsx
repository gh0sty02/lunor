import type { BrowseDirResultT } from "@lunor/shared";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Folder, FolderOpen, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../api/client.js";

export function FolderBrowserDialog({
  initialPath,
  onSelect,
  onClose,
}: {
  initialPath: string;
  onSelect: (path: string) => void;
  onClose: () => void;
}) {
  const [path, setPath] = useState(initialPath);
  const browse = useQuery({
    queryKey: ["browse-dirs", path],
    queryFn: () =>
      api<BrowseDirResultT>(
        `/api/browse-dirs?path=${encodeURIComponent(path)}`,
      ),
  });

  useEffect(() => {
    if (browse.data && browse.data.path !== path) setPath(browse.data.path);
  }, [browse.data, path]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const current = browse.data?.path ?? path;

  return createPortal(
    <>
      <button
        type="button"
        aria-label="Close folder browser"
        title="Close folder browser"
        tabIndex={-1}
        className="modal-backdrop fixed inset-0 z-50 border-0 bg-black/75 p-0"
        onClick={onClose}
      />
      <dialog
        open
        aria-modal="true"
        aria-labelledby="folder-browser-title"
        className="modal-surface surface-pop fixed left-1/2 top-1/2 z-50 m-0 max-h-[min(80vh,640px)] w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[10px] bg-[var(--surface-2)] p-6"
      >
        <h2 id="folder-browser-title" className="text-xl font-semibold">
          Choose a folder
        </h2>
        <p
          className="mt-2 truncate font-mono text-xs"
          style={{ color: "var(--text-2)" }}
          title={current}
        >
          {current}
        </p>
        <div className="mt-4 max-h-80 overflow-auto rounded-[8px] border border-[var(--border)] bg-[var(--surface-1)]">
          {browse.isLoading ? (
            <div className="flex items-center justify-center p-6">
              <LoaderCircle
                size={16}
                className="animate-spin"
                style={{ color: "var(--text-2)" }}
              />
            </div>
          ) : browse.isError ? (
            <p className="p-4 text-sm" style={{ color: "var(--danger)" }}>
              {(browse.error as Error).message}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {browse.data?.parent !== null ? (
                <li>
                  <button
                    type="button"
                    title="Go to parent folder"
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[var(--surface-3)]"
                    onClick={() => setPath(browse.data?.parent ?? path)}
                  >
                    <ChevronRight
                      size={14}
                      className="rotate-180"
                      style={{ color: "var(--text-2)" }}
                    />
                    ..
                  </button>
                </li>
              ) : null}
              {browse.data?.entries.map((entry) => (
                <li key={entry.path}>
                  <button
                    type="button"
                    title={entry.path}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[var(--surface-3)]"
                    onClick={() => setPath(entry.path)}
                  >
                    <Folder size={14} style={{ color: "var(--text-2)" }} />
                    {entry.name}
                  </button>
                </li>
              ))}
              {browse.data && browse.data.entries.length === 0 ? (
                <li className="p-4 text-sm" style={{ color: "var(--text-2)" }}>
                  No subfolders here.
                </li>
              ) : null}
            </ul>
          )}
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            title="Cancel"
            className="rounded-md border border-[var(--border)] px-4 py-2 text-sm hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            title="Select this folder"
            className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--bg)]"
            onClick={() => onSelect(current)}
          >
            <FolderOpen size={14} />
            Select this folder
          </button>
        </div>
      </dialog>
    </>,
    document.body,
  );
}
