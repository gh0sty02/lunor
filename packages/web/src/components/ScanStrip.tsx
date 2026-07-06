import type { ScanStatusT } from "@lunor/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { api } from "../api/client.js";
import { toast } from "./Toaster.js";

export function ScanStrip() {
  const qc = useQueryClient();
  const scan = useQuery({
    queryKey: ["scan-status"],
    queryFn: () => api<ScanStatusT>("/api/scans/current"),
    refetchInterval: (q) =>
      ["queued", "discovering", "sizing"].includes(q.state.data?.state ?? "")
        ? 1000
        : false,
  });
  const status = scan.data;

  if (!status || !["queued", "discovering", "sizing"].includes(status.state)) {
    return null;
  }

  const message =
    status.foldersWalked > 0
      ? `Scanning folder ${status.foldersWalked} - ${status.reposFound} repos found.`
      : status.reposFound > 0
        ? `Scanning folders - ${status.reposFound} repos found.`
        : "Scanning folders - repos appear as they are found.";

  return (
    <div className="border-b border-[var(--border)] bg-[var(--surface-1)]">
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 px-6 py-2 text-xs">
        <div
          className="flex items-center gap-3"
          style={{ color: "var(--text-2)" }}
        >
          <span className="status-pulse flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
            <LoaderCircle size={11} className="animate-spin" />
          </span>
          <output>{message}</output>
        </div>
        <button
          type="button"
          title="Cancel scan"
          className="rounded-md px-2 py-1 text-xs font-medium hover:bg-[var(--surface-2)]"
          style={{ color: "var(--text-1)" }}
          onClick={async () => {
            try {
              await api("/api/scans/cancel", { method: "POST" });
              qc.invalidateQueries();
              toast("Scan cancelled.");
            } catch (error) {
              toast(
                error instanceof Error
                  ? `Could not cancel scan. ${error.message}`
                  : "Could not cancel scan.",
              );
            }
          }}
        >
          Cancel scan
        </button>
      </div>
    </div>
  );
}
