import type { DepFolderT, RepoT } from "@lunor/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  Clock3,
  Code2,
  Copy,
  FolderOpen,
  FolderX,
  HardDrive,
  LoaderCircle,
  StickyNote,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { api } from "../api/client.js";
import { fmtSize, repoStateLabel } from "../lib/format.js";
import { useRepoAction } from "../lib/useRepoAction.js";
import { DeleteDepsDialog } from "./DeleteDepsDialog.js";
import { toast } from "./Toaster.js";

type RepoEvent = {
  id: string;
  eventType: string;
  metadataJson: string | null;
  createdAt: string;
};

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
  const repoAction = useRepoAction(repoId);

  useEffect(() => {
    setNote(repo?.note ?? "");
  }, [repo?.note]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (showDelete) return;
      if (event.key === "Escape") onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, showDelete]);

  const events = useQuery({
    queryKey: ["repo-events", repoId],
    queryFn: () => api<RepoEvent[]>(`/api/repos/${repoId}/events`),
    enabled: repoId.length > 0,
    refetchInterval: 1500,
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
    onSuccess: () => {
      qc.invalidateQueries();
      toast("Note saved.");
    },
    onError: (error) => toast(error.message),
  });
  const archive = useMutation({
    mutationFn: (isArchived: boolean) =>
      api(`/api/repos/${repoId}`, {
        method: "PATCH",
        body: JSON.stringify({ isArchived }),
      }),
    onSuccess: (_data, isArchived) => {
      qc.invalidateQueries();
      toast(isArchived ? "Repo archived." : "Repo unarchived.");
    },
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
      <button
        type="button"
        aria-label="Close modal"
        title="Close modal"
        tabIndex={-1}
        className="modal-backdrop fixed inset-0 z-40 border-0 bg-black/70 p-0"
        onClick={onClose}
      />
      <dialog
        open
        aria-modal="true"
        aria-labelledby="repo-detail-title"
        className="modal-surface surface-pop fixed left-1/2 top-1/2 z-50 m-0 max-h-[min(88vh,860px)] w-[calc(100vw-2rem)] max-w-[920px] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-[10px] bg-[var(--surface-2)] p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
          <div className="min-w-0">
            <h2
              id="repo-detail-title"
              className="truncate text-[20px] font-semibold leading-6"
            >
              {repo.name}
            </h2>
            <p className="mt-2 text-sm" style={{ color: "var(--text-2)" }}>
              {repoStateLabel(repo)}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            title="Close modal"
            className="shrink-0 rounded-md p-2 hover:bg-[var(--surface-3)]"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <Section title="Location" icon={<Copy size={15} />}>
            <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-1)] p-3">
              <p
                className="truncate font-mono text-xs"
                title={repo.path}
                style={{ color: "var(--text-2)" }}
              >
                {repo.path}
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <SecondaryButton
                label="Copy path"
                icon={<Copy size={14} />}
                onClick={() =>
                  navigator.clipboard
                    .writeText(repo.path)
                    .then(() => toast("Path copied."))
                }
              />
              <SecondaryButton
                label="Copy cd"
                icon={<Copy size={14} />}
                onClick={() =>
                  navigator.clipboard
                    .writeText(`cd "${repo.path}"`)
                    .then(() => toast("cd command copied."))
                }
              />
            </div>
          </Section>

          <Section title="Actions" icon={<Code2 size={15} />}>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <SecondaryButton
                label="Code"
                icon={<Code2 size={14} />}
                onClick={() => repoAction.mutate("open-vscode")}
              />
              <SecondaryButton
                label="Terminal"
                icon={<Terminal size={14} />}
                onClick={() => repoAction.mutate("open-terminal")}
              />
              <SecondaryButton
                label="Files"
                icon={<FolderOpen size={14} />}
                onClick={() => repoAction.mutate("open-file-manager")}
              />
            </div>
          </Section>

          <Section title="Note" icon={<StickyNote size={15} />}>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              onBlur={() => saveNote.mutate(note)}
              placeholder="Add a note for future you"
              className="h-32 w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface-1)] p-3 text-sm hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
            />
          </Section>

          <Section title="Storage" icon={<HardDrive size={15} />}>
            <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-1)] p-3">
              <p className="font-mono text-xs">
                Repo {fmtSize(repo.sizeBytes)} - deps{" "}
                {fmtSize(repo.depsSizeBytes)}
              </p>
            </div>
            {(depFolders.data ?? []).length > 0 ? (
              <>
                <ul className="mt-3 space-y-2">
                  {(depFolders.data ?? []).map((folder) => (
                    <li
                      key={folder.id}
                      className="flex items-center gap-2 text-xs"
                    >
                      <span className="rounded-full bg-[var(--surface-1)] px-2 py-0.5 font-mono">
                        {folder.type}
                      </span>
                      <span
                        className="min-w-0 flex-1 truncate font-mono"
                        style={{ color: "var(--text-2)" }}
                      >
                        {folder.path}
                      </span>
                      <span className="font-mono">
                        {fmtSize(folder.sizeBytes)}
                      </span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  title="Clean dependencies"
                  className="mt-4 inline-flex items-center gap-2 rounded-md border border-[var(--border)] px-3 py-2 text-sm font-medium hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
                  onClick={() => setShowDelete(true)}
                >
                  <Trash2 size={14} />
                  Clean dependencies
                </button>
              </>
            ) : (
              <p className="mt-3 text-xs" style={{ color: "var(--text-2)" }}>
                {repo.isMissing
                  ? "Repo is missing on disk, so dependency folders cannot be checked."
                  : "No dependency folders found."}
              </p>
            )}
          </Section>

          <Section title="Activity" icon={<Clock3 size={15} />}>
            {(events.data ?? []).length > 0 ? (
              <ul
                className="space-y-2 text-xs"
                style={{ color: "var(--text-2)" }}
              >
                {(events.data ?? []).map((event) => (
                  <li
                    key={event.id}
                    className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2"
                  >
                    <span>{event.eventType}</span>
                    <span className="font-mono">
                      {new Date(event.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs" style={{ color: "var(--text-2)" }}>
                No activity recorded yet.
              </p>
            )}
          </Section>

          <Section title="Visibility" icon={<Archive size={15} />}>
            <p className="text-xs" style={{ color: "var(--text-2)" }}>
              Archive hides this repo from default views. Nothing on disk
              changes.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <SecondaryButton
                label={repo.isArchived ? "Unarchive" : "Archive"}
                icon={
                  archive.isPending ? (
                    <LoaderCircle size={14} className="animate-spin" />
                  ) : repo.isArchived ? (
                    <ArchiveRestore size={14} />
                  ) : (
                    <Archive size={14} />
                  )
                }
                onClick={() => archive.mutate(!repo.isArchived)}
              />
              {repo.isMissing ? (
                <SecondaryButton
                  label="Remove from index"
                  icon={<FolderX size={14} />}
                  onClick={() => remove.mutate()}
                />
              ) : null}
            </div>
            {repo.isMissing ? (
              <p className="mt-3 text-xs" style={{ color: "var(--text-2)" }}>
                Remove from index only deletes Lunor&apos;s record. The repo
                stays on disk.
              </p>
            ) : null}
          </Section>
        </div>
      </dialog>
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

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] p-4">
      <h3 className="flex items-center gap-2 text-[13px] font-semibold">
        <span style={{ color: "var(--text-2)" }}>{icon}</span>
        {title}
      </h3>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function SecondaryButton({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] px-3 py-2 text-sm font-medium hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]"
      onClick={onClick}
    >
      {icon}
      {label}
    </button>
  );
}
