import type { ScanStatusT } from "@lunor/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client.js";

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
  const s = scan.data;
  if (!s || !["queued", "discovering", "sizing"].includes(s.state)) return null;
  return (
    <output
      className="flex items-center gap-3 px-4 py-1.5 text-xs"
      style={{
        background: "var(--surface-2)",
        borderBottom: "1px solid var(--border)",
        color: "var(--text-2)",
      }}
    >
      <span>Scanning… {s.reposFound} repos found</span>
      <button
        type="button"
        onClick={async () => {
          await api("/api/scans/cancel", { method: "POST" });
          qc.invalidateQueries();
        }}
        className="underline"
      >
        Cancel
      </button>
    </output>
  );
}
