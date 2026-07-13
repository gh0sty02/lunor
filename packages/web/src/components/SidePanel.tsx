import type { DepFolderT, RepoT } from "@lunor/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  Check,
  Code2,
  Copy,
  FolderOpen,
  FolderX,
  LoaderCircle,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { api } from "../api/client.js";
import { activityLabel, fmtSize, rel, repoStateLabel } from "../lib/format.js";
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
  restoreFocus,
}: {
  repo: RepoT | null;
  repoId: string;
  onClose: () => void;
  onClearSelection: () => void;
  restoreFocus?: HTMLElement | null;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const qc = useQueryClient();
  const [note, setNote] = useState(repo?.note ?? "");
  const [noteStatus, setNoteStatus] = useState<"idle" | "saving" | "saved">(
    "idle",
  );
  const [showDelete, setShowDelete] = useState(false);
  const repoAction = useRepoAction(repoId);
  useEffect(() => {
    setNote(repo?.note ?? "");
    setNoteStatus("idle");
    panelRef.current?.focus();
  }, [repo?.note]);
  useEffect(() => {
    const outside = (event: MouseEvent) => {
      if (!panelRef.current?.contains(event.target as Node)) onClose();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !showDelete) onClose();
    };
    document.addEventListener("mousedown", outside);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", outside);
      window.removeEventListener("keydown", key);
    };
  }, [onClose, showDelete]);
  useEffect(
    () => () => {
      restoreFocus?.focus();
    },
    [restoreFocus],
  );
  const events = useQuery({
    queryKey: ["repo-events", repoId],
    queryFn: () => api<RepoEvent[]>(`/api/repos/${repoId}/events`),
    enabled: Boolean(repoId),
    refetchInterval: 1500,
  });
  const depFolders = useQuery({
    queryKey: ["dep-folders", repoId],
    queryFn: () => api<DepFolderT[]>(`/api/repos/${repoId}/dep-folders`),
    enabled: Boolean(repoId && repo && !repo.isMissing),
  });
  const saveNote = useMutation({
    mutationFn: (value: string) =>
      api(`/api/repos/${repoId}`, {
        method: "PATCH",
        body: JSON.stringify({ note: value.trim() ? value : null }),
      }),
    onMutate: () => setNoteStatus("saving"),
    onSuccess: () => {
      qc.invalidateQueries();
      setNoteStatus("saved");
    },
    onError: (error) => {
      setNoteStatus("idle");
      toast(error.message);
    },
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
  const state =
    repo.gitStatus === "dirty"
      ? "Dirty"
      : activityLabel(repo) === "stale"
        ? "Stale"
        : "Active";
  const copyPath = () =>
    navigator.clipboard
      .writeText(repo.path)
      .then(() => toast("Path copied."))
      .catch(() => toast("Could not copy path."));
  return (
    <aside
      ref={panelRef}
      className="repo-panel"
      tabIndex={-1}
      aria-labelledby="repo-detail-title"
    >
      <div className="panel-header">
        <span
          className={`status-dot ${state.toLowerCase()}`}
          aria-label={state}
        />
        <h2 id="repo-detail-title">{repo.name}</h2>
        {repo.gitStatus === "dirty" ? (
          <span className="dirty-badge">dirty</span>
        ) : null}
        <button
          type="button"
          className="icon-btn panel-close"
          aria-label="Close details"
          title="Close details"
          onClick={onClose}
        >
          <X size={17} />
        </button>
      </div>
      <div className="panel-path">
        <span title={repo.path}>{repo.path}</span>
        <button
          type="button"
          className="icon-btn"
          aria-label="Copy path"
          title="Copy path"
          onClick={copyPath}
        >
          <Copy size={14} />
        </button>
      </div>
      <dl className="panel-details">
        <Detail label="Branch" value={repo.currentBranch} mono />
        <Detail label="State" value={repoStateLabel(repo)} />
        <Detail label="Repo size" value={fmtSize(repo.sizeBytes)} mono />
        <Detail
          label="Dependency size"
          value={
            repo.depsSizeBytes === null ? null : fmtSize(repo.depsSizeBytes)
          }
          mono
        />
        <Detail
          label="Last activity"
          value={repo.lastModifiedAt ? rel(repo.lastModifiedAt) : null}
          mono
        />
      </dl>
      <div className="panel-actions">
        <OpenButton
          label="Editor"
          icon={<Code2 size={14} />}
          onClick={() => repoAction.mutate("open-vscode")}
        />
        <OpenButton
          label="Terminal"
          icon={<Terminal size={14} />}
          onClick={() => repoAction.mutate("open-terminal")}
        />
        <OpenButton
          label="Files"
          icon={<FolderOpen size={14} />}
          onClick={() => repoAction.mutate("open-file-manager")}
        />
      </div>
      <label className="panel-label" htmlFor="repo-note">
        Notes
      </label>
      <textarea
        id="repo-note"
        value={note}
        onChange={(event) => {
          setNote(event.target.value);
          setNoteStatus("idle");
        }}
        onBlur={() => saveNote.mutate(note)}
        placeholder="Add a note for future you"
        className="panel-note"
      />
      {noteStatus !== "idle" ? (
        <span className="note-status">
          {noteStatus === "saving" ? (
            <>
              <LoaderCircle size={12} />
              Saving…
            </>
          ) : (
            <>
              <Check size={12} />
              Saved
            </>
          )}
        </span>
      ) : null}
      <div className="panel-danger">
        <DangerAction
          label={repo.isArchived ? "Unarchive" : "Archive"}
          consequence="Changes visibility, not files on disk."
          icon={
            repo.isArchived ? (
              <ArchiveRestore size={14} />
            ) : (
              <Archive size={14} />
            )
          }
          onClick={() => {
            if (
              window.confirm(
                repo.isArchived
                  ? `Unarchive ${repo.name}?`
                  : `Archive ${repo.name}?`,
              )
            )
              archive.mutate(!repo.isArchived);
          }}
        />
        <DangerAction
          label="Remove from index"
          consequence="Stops tracking without touching the repo on disk."
          icon={<FolderX size={14} />}
          onClick={() => {
            if (window.confirm(`Remove ${repo.name} from the Lunor index?`))
              remove.mutate();
          }}
        />
      </div>
      {depFolders.data?.length ? (
        <button
          type="button"
          className="panel-clean"
          onClick={() => setShowDelete(true)}
        >
          <Trash2 size={14} />
          Clean dependencies
        </button>
      ) : null}
      {events.data?.length ? (
        <p className="panel-events">{events.data.length} recorded actions</p>
      ) : null}
      {showDelete && depFolders.data ? (
        <DeleteDepsDialog
          repoId={repo.id}
          folders={depFolders.data}
          onDone={() => setShowDelete(false)}
          onClose={() => setShowDelete(false)}
        />
      ) : null}
    </aside>
  );
}

function Detail({
  label,
  value,
  mono = false,
}: { label: string; value: string | null; mono?: boolean }) {
  return value ? (
    <div>
      <dt>{label}</dt>
      <dd className={mono ? "mono" : ""}>{value}</dd>
    </div>
  ) : null;
}
function OpenButton({
  label,
  icon,
  onClick,
}: { label: string; icon: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="panel-action" onClick={onClick}>
      {icon}
      {label}
    </button>
  );
}
function DangerAction({
  label,
  consequence,
  icon,
  onClick,
}: {
  label: string;
  consequence: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <div>
      <button type="button" className="danger-action" onClick={onClick}>
        {icon}
        {label}
      </button>
      <p>{consequence}</p>
    </div>
  );
}
