import type { DeleteDepsResultT, DepFolderT } from "@lunor/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "../api/client.js";
import { fmtSize } from "../lib/format.js";
import { toast } from "./Toaster.js";

export function DeleteDepsDialog({
  repoId,
  folders,
  onDone,
  onClose,
}: {
  repoId: string;
  folders: DepFolderT[];
  onDone: () => void;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const total = folders.reduce(
    (sum, folder) => sum + (folder.sizeBytes ?? 0),
    0,
  );
  const remove = useMutation({
    mutationFn: () =>
      api<DeleteDepsResultT>(`/api/repos/${repoId}/delete-deps`, {
        method: "POST",
        body: JSON.stringify({ folderIds: folders.map((folder) => folder.id) }),
      }),
    onSuccess: (result) => {
      qc.invalidateQueries();
      if (result.failed.length > 0) {
        toast(`Deleted with ${result.failed.length} failure(s).`);
      } else {
        toast(`Freed ${fmtSize(result.freedBytes)}.`);
      }
      onDone();
    },
    onError: (error) => toast(error.message),
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape is handled by the window keydown listener above
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 px-4"
      onClick={onClose}
    >
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: stopPropagation only, no independent action */}
      <div
        className="w-full max-w-2xl rounded-2xl p-6"
        style={{
          background: "var(--surface-2)",
          border: "1px solid var(--border)",
          boxShadow: "0 20px 80px rgba(0,0,0,0.45)",
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="text-xl font-semibold">
          Permanently delete dependencies
        </h2>
        <p className="mt-2 text-sm" style={{ color: "var(--text-2)" }}>
          This removes regenerable dependency folders only. Source files stay on
          disk.
        </p>
        <ul className="mt-5 max-h-72 space-y-2 overflow-auto">
          {folders.map((folder) => (
            <li
              key={folder.id}
              className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm"
              style={{ background: "var(--surface-1)" }}
            >
              <span className="rounded-full px-2 py-0.5 font-mono text-xs">
                {folder.type}
              </span>
              <span className="min-w-0 flex-1 truncate font-mono text-xs">
                {folder.path}
              </span>
              <span className="font-mono text-xs">
                {fmtSize(folder.sizeBytes)}
              </span>
            </li>
          ))}
        </ul>
        <div
          className="mt-5 flex items-center justify-between rounded-xl px-4 py-3"
          style={{ background: "var(--surface-1)" }}
        >
          <span className="text-sm" style={{ color: "var(--text-2)" }}>
            Total
          </span>
          <span className="font-mono text-sm">{fmtSize(total)}</span>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm hover:border-[var(--border-strong)]"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="rounded-lg px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-60"
            style={{ background: "var(--danger)", color: "#130b0b" }}
            onClick={() => remove.mutate()}
            disabled={remove.isPending}
          >
            {remove.isPending
              ? "Deleting..."
              : `Permanently delete ${fmtSize(total)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
