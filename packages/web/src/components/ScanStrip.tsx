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
  const warnings = status?.warnings ?? [];

  if (
    !status ||
    (!["queued", "discovering", "sizing"].includes(status.state) &&
      warnings.length === 0 &&
      status.elapsedMs == null)
  ) {
    return null;
  }

  const message = ["queued", "discovering", "sizing"].includes(status.state)
    ? status.foldersWalked > 0
      ? `Scanning folder ${status.foldersWalked} - ${status.reposFound} repos found.`
      : status.reposFound > 0
        ? `Scanning folders - ${status.reposFound} repos found.`
        : "Scanning folders - repos appear as they are found."
    : `Scanned ${status.reposFound} repos in ${((status.elapsedMs ?? 0) / 1000).toFixed(1)}s.`;

  return (
    <div className="border-b border-[var(--border)] bg-[var(--surface-1)]">
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 px-6 py-2 text-xs">
        <div
          className="flex items-center gap-3"
          style={{ color: "var(--text-2)" }}
        >
          <span className="status-pulse flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
            {!["queued", "discovering", "sizing"].includes(status.state) ? (
              "✓"
            ) : (
              <LoaderCircle size={11} className="animate-spin" />
            )}
          </span>
          <output>{message}</output>
          {warnings.map((warning) => (
            <span key={warning} style={{ color: "var(--warn)" }}>
              {warning}
            </span>
          ))}
        </div>
        {!["queued", "discovering", "sizing"].includes(status.state) ? null : (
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
        )}
      </div>
    </div>
  );
}
