import type { RepoT } from "@lunor/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { ScanStrip } from "../components/ScanStrip.js";

function fmtSize(n: number | null) {
  if (n === null) return "…";
  if (n > 1e9) return `${(n / 1e9).toFixed(1)} GB`;
  if (n > 1e6) return `${(n / 1e6).toFixed(0)} MB`;
  return `${Math.ceil(n / 1e3)} KB`;
}

export function Dashboard() {
  const repos = useQuery({
    queryKey: ["repos"],
    queryFn: () => api<RepoT[]>("/api/repos"),
    refetchInterval: 2000,
  });
  const list = repos.data ?? [];
  return (
    <main className="min-h-screen">
      <header
        className="px-6 py-4 flex items-center justify-between"
        style={{ borderBottom: "1px solid var(--border)" }}
      >
        <h1 className="text-xl font-semibold">Lunor</h1>
        <button
          type="button"
          onClick={() => api("/api/scan-folders/scan-all", { method: "POST" })}
          className="rounded-md px-3 py-1.5 text-sm font-medium"
          style={{ background: "var(--accent)", color: "var(--bg)" }}
        >
          Scan All
        </button>
      </header>
      <ScanStrip />
      {list.length === 0 ? (
        <p className="p-10 text-center" style={{ color: "var(--text-2)" }}>
          No repositories found in your scan folders.
        </p>
      ) : (
        <ul className="px-6 py-4">
          {list.map((r) => (
            <li
              key={r.id}
              className="flex items-center gap-4 py-2 text-sm"
              style={{
                borderBottom: "1px solid var(--border)",
                opacity: r.isMissing ? 0.5 : 1,
              }}
            >
              <span className="font-semibold w-56 truncate">{r.name}</span>
              <span
                className="font-mono text-xs"
                style={{ color: "var(--text-2)" }}
              >
                {r.stackMarkers.join(" · ")}
              </span>
              <span
                className="ml-auto font-mono text-xs"
                style={{ color: "var(--text-2)" }}
              >
                {fmtSize(r.sizeBytes)}
              </span>
              {r.isMissing && (
                <span className="text-xs" style={{ color: "var(--warn)" }}>
                  missing
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
