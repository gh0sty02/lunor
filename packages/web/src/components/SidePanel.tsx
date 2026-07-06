import type { DepFolderT, RepoT } from "@lunor/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  Clock,
  Code2,
  Copy,
  FolderOpen,
  FolderX,
  HardDrive,
  StickyNote,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api/client.js";
import { activityLabel, fmtSize, rel } from "../lib/format.js";
import { DeleteDepsDialog } from "./DeleteDepsDialog.js";
import { toast } from "./Toaster.js";

type RepoEvent = {
  id: string;
  eventType: string;
  metadataJson: string | null;
  createdAt: string;
};

async function triggerAction(repoId: string, action: string) {
  await api(`/api/repos/${repoId}/${action}`, { method: "POST" });
}

export function SidePanel({
  repo,
  repoId,
  onClose,
  onClearSelection,
}: {
  repo: RepoT | null;
  repoId: string;
  onClose: () => void;
  onClearSelection: () => void;
}) {
  const qc = useQueryClient();
  const [note, setNote] = useState(repo?.note ?? "");
  const [showDelete, setShowDelete] = useState(false);

  useEffect(() => {
    setNote(repo?.note ?? "");
  }, [repo?.note]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const events = useQuery({
    queryKey: ["repo-events", repoId],
    queryFn: () => api<RepoEvent[]>(`/api/repos/${repoId}/events`),
    enabled: repoId.length > 0,
  });
  const depFolders = useQuery({
    queryKey: ["dep-folders", repoId],
    queryFn: () => api<DepFolderT[]>(`/api/repos/${repoId}/dep-folders`),
    enabled: repoId.length > 0 && Boolean(repo) && !repo?.isMissing,
  });
  const saveNote = useMutation({
    mutationFn: (value: string) =>
      api(`/api/repos/${repoId}`, {
        method: "PATCH",
        body: JSON.stringify({ note: value.trim() ? value : null }),
      }),
    onSuccess: () => qc.invalidateQueries(),
    onError: (error) => toast(error.message),
  });
  const archive = useMutation({
    mutationFn: (isArchived: boolean) =>
      api(`/api/repos/${repoId}`, {
        method: "PATCH",
        body: JSON.stringify({ isArchived }),
      }),
    onSuccess: () => qc.invalidateQueries(),
    onError: (error) => toast(error.message),
  });
  const remove = useMutation({
    mutationFn: () => api(`/api/repos/${repoId}/index`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries();
      onClearSelection();
      toast("Removed from index.");
    },
    onError: (error) => toast(error.message),
  });

  if (!repo) return null;

  return (
    <>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape is handled by the window keydown listener above */}
      <div
        className="fixed inset-0 z-30 bg-black/40"
        style={{ top: "var(--header-h)" }}
        onClick={onClose}
      />
      <aside
        className="fixed right-0 z-40 w-[420px] max-w-full overflow-auto p-6"
        style={{
          top: "var(--header-h)",
          height: "calc(100vh - var(--header-h))",
          background: "var(--surface-2)",
          borderLeft: "1px solid var(--border)",
          boxShadow: "0 20px 80px rgba(0,0,0,0.45)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{
                  background:
                    repo.isMissing || repo.gitStatus === "dirty"
                      ? "var(--warn)"
                      : "var(--ok)",
                }}
              />
              <h2 className="truncate text-xl font-semibold">{repo.name}</h2>
            </div>
            <p className="mt-2 text-sm" style={{ color: "var(--text-2)" }}>
              {activityLabel(repo)} · modified {rel(repo.lastModifiedAt)}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close panel"
            className="shrink-0 rounded-lg p-1.5 hover:bg-[var(--surface-3)]"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-6 space-y-4">
          <button
            type="button"
            title="Click to copy the full path"
            className="group flex w-full items-center gap-2 rounded-xl p-3 text-left font-mono text-xs hover:bg-[var(--surface-3)]"
            style={{ background: "var(--surface-1)" }}
            onClick={async () => {
              await navigator.clipboard.writeText(repo.path);
              toast("Copied path.");
            }}
          >
            <span className="min-w-0 flex-1 truncate">{repo.path}</span>
            <Copy
              size={14}
              className="shrink-0 opacity-60 group-hover:opacity-100"
              style={{ color: "var(--text-2)" }}
            />
          </button>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              title={`Copy cd "${repo.path}"`}
              className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
              onClick={() =>
                navigator.clipboard
                  .writeText(`cd "${repo.path}"`)
                  .then(() => toast("Copied cd command."))
              }
            >
              <Copy size={15} />
              Copy cd
            </button>
            <button
              type="button"
              title="Open in VS Code"
              className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
              onClick={() =>
                triggerAction(repo.id, "open-vscode").catch((error: Error) =>
                  toast(error.message),
                )
              }
            >
              <Code2 size={15} />
              Code
            </button>
            <button
              type="button"
              title="Open in your default terminal"
              className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
              onClick={() =>
                triggerAction(repo.id, "open-terminal").catch((error: Error) =>
                  toast(error.message),
                )
              }
            >
              <Terminal size={15} />
              Terminal
            </button>
            <button
              type="button"
              title="Open in your file manager"
              className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
              onClick={() =>
                triggerAction(repo.id, "open-file-manager").catch(
                  (error: Error) => toast(error.message),
                )
              }
            >
              <FolderOpen size={15} />
              Files
            </button>
          </div>

          <section
            className="rounded-2xl p-4"
            style={{ background: "var(--surface-1)" }}
          >
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <StickyNote size={15} style={{ color: "var(--text-2)" }} />
              Note
            </h3>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              onBlur={() => saveNote.mutate(note)}
              placeholder="Add a note about this repo…"
              className="mt-3 h-28 w-full rounded-xl p-3 text-sm hover:border-[var(--border-strong)]"
              style={{
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
              }}
            />
          </section>

          <section
            className="rounded-2xl p-4"
            style={{ background: "var(--surface-1)" }}
          >
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <HardDrive size={15} style={{ color: "var(--text-2)" }} />
              Size
            </h3>
            <p className="mt-3 font-mono text-xs">
              Total {fmtSize(repo.sizeBytes)} · deps{" "}
              {fmtSize(repo.depsSizeBytes)}
            </p>
            {(depFolders.data ?? []).length > 0 ? (
              <ul className="mt-3 space-y-2">
                {(depFolders.data ?? []).map((folder) => (
                  <li
                    key={folder.id}
                    className="flex items-center gap-2 text-xs"
                  >
                    <span className="rounded-full px-2 py-0.5 font-mono">
                      {folder.type}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-mono">
                      {folder.path}
                    </span>
                    <span className="font-mono">
                      {fmtSize(folder.sizeBytes)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs" style={{ color: "var(--text-2)" }}>
                {repo.isMissing
                  ? "Repo is missing on disk - dependency folders unavailable."
                  : "No dependency folders found."}
              </p>
            )}
            {!repo.isMissing && (depFolders.data?.length ?? 0) > 0 ? (
              <button
                type="button"
                className="mt-4 flex items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
                onClick={() => setShowDelete(true)}
              >
                <Trash2 size={15} />
                Clean dependencies
              </button>
            ) : null}
          </section>

          <section
            className="rounded-2xl p-4"
            style={{ background: "var(--surface-1)" }}
          >
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Clock size={15} style={{ color: "var(--text-2)" }} />
              Events
            </h3>
            {(events.data ?? []).length > 0 ? (
              <ul
                className="mt-3 space-y-2 text-xs"
                style={{ color: "var(--text-2)" }}
              >
                {(events.data ?? []).map((event) => (
                  <li
                    key={event.id}
                    className="flex items-center justify-between gap-3"
                  >
                    <span>{event.eventType}</span>
                    <span className="font-mono">{rel(event.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs" style={{ color: "var(--text-2)" }}>
                No events yet.
              </p>
            )}
          </section>

          <section className="flex flex-wrap gap-3">
            <button
              type="button"
              className="flex items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
              onClick={() => {
                const next = !repo.isArchived;
                const ok = window.confirm(
                  "Archive hides the repo from the default view. Nothing on disk changes.",
                );
                if (ok) archive.mutate(next);
              }}
            >
              {repo.isArchived ? (
                <ArchiveRestore size={15} />
              ) : (
                <Archive size={15} />
              )}
              {repo.isArchived ? "Unarchive" : "Archive"}
            </button>
            {repo.isMissing ? (
              <button
                type="button"
                className="flex items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
                onClick={() => remove.mutate()}
              >
                <FolderX size={15} />
                Remove from index
              </button>
            ) : null}
          </section>
        </div>
      </aside>
      {showDelete && depFolders.data ? (
        <DeleteDepsDialog
          repoId={repo.id}
          folders={depFolders.data}
          onDone={() => setShowDelete(false)}
          onClose={() => setShowDelete(false)}
        />
      ) : null}
    </>
  );
}
