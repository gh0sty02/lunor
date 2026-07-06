import type { DeleteDepsResultT, DepFolderT } from "@lunor/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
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
        toast(
          "Could not delete dependencies. Check permissions and try again.",
        );
      } else {
        toast("Dependencies deleted.");
      }
      onDone();
    },
    onError: () =>
      toast("Could not delete dependencies. Check permissions and try again."),
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <>
      <button
        type="button"
        aria-label="Close confirmation"
        title="Close confirmation"
        tabIndex={-1}
        className="modal-backdrop fixed inset-0 z-50 border-0 bg-black/75 p-0"
        onClick={onClose}
      />
      <dialog
        open
        aria-modal="true"
        aria-labelledby="delete-deps-title"
        className="modal-surface surface-pop fixed left-1/2 top-1/2 z-50 m-0 max-h-[calc(100vh-2rem)] w-[calc(100vw-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-[10px] bg-[var(--surface-2)] p-6"
      >
        <h2 id="delete-deps-title" className="text-xl font-semibold">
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
              className="flex items-center gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-sm"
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
        <div className="mt-5 flex items-center justify-between rounded-[8px] border border-[var(--border)] bg-[var(--surface-1)] px-4 py-3">
          <span className="text-sm" style={{ color: "var(--text-2)" }}>
            Total
          </span>
          <span className="font-mono text-sm">{fmtSize(total)}</span>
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
            title={`Permanently delete ${fmtSize(total)}`}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--danger)] px-4 py-2 text-sm font-medium text-[#190d0d] disabled:opacity-60"
            onClick={() => remove.mutate()}
            disabled={remove.isPending}
          >
            {remove.isPending ? (
              <>
                <LoaderCircle size={14} className="animate-spin" />
                Deleting
              </>
            ) : (
              `Permanently delete ${fmtSize(total)}`
            )}
          </button>
        </div>
      </dialog>
    </>
  );
}
