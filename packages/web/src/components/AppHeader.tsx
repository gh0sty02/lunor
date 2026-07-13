import type { ScanStatusT } from "@lunor/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import { api } from "../api/client.js";
import { FolderManager } from "./FolderManager.js";
import { toast } from "./Toaster.js";

export function AppHeader({ title: _title }: { title?: string }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const qc = useQueryClient();
  const scan = useQuery({
    queryKey: ["scan-status"],
    queryFn: () => api<ScanStatusT>("/api/scans/current"),
    refetchInterval: (q) =>
      ["queued", "discovering", "sizing"].includes(q.state.data?.state ?? "")
        ? 1000
        : false,
  });
  const startScan = useMutation({
    mutationFn: () => api("/api/scan-folders/scan-all", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["scan-status"] }),
    onError: (error) => toast(`Could not start scan. ${error.message}`.trim()),
  });

  const isScanning = ["queued", "discovering", "sizing"].includes(
    scan.data?.state ?? "",
  );

  return (
    <header className="app-header">
      <div className="app-header-inner">
        <div className="wordmark">
          <span className="moon-dot" aria-hidden="true" />
          Lunor
        </div>
        <nav className="app-nav">
          <NavLink to="/" active={pathname === "/"}>
            Dashboard
          </NavLink>
          <NavLink to="/cleanup" active={pathname === "/cleanup"}>
            Cleanup
          </NavLink>
        </nav>
        <div className="header-actions">
          <FolderManager />
          <button
            type="button"
            title={isScanning ? "Scanning repos" : "Scan now"}
            className="btn btn-primary"
            style={{
              borderColor: isScanning ? "var(--border)" : "var(--accent)",
              background: isScanning ? "var(--surface-1)" : undefined,
              color: isScanning ? "var(--text-2)" : undefined,
            }}
            onClick={() => startScan.mutate()}
            disabled={isScanning || startScan.isPending}
          >
            {isScanning ? (
              <>
                <LoaderCircle size={14} className="animate-spin" />
                Scanning
              </>
            ) : (
              "Scan now"
            )}
          </button>
        </div>
      </div>
    </header>
  );
}

function NavLink({
  to,
  active,
  children,
}: {
  to: "/" | "/cleanup";
  active: boolean;
  children: string;
}) {
  return (
    <Link
      to={to}
      title={children}
      search={
        to === "/"
          ? {
              q: "",
              filter: "all",
              sort: "recently-modified",
              sortDir: "",
              folder: "",
              repo: "",
            }
          : { repo: "" }
      }
      className="nav-link"
      style={{
        background: active ? "var(--surface-2)" : "transparent",
        color: active ? "var(--text-1)" : "var(--text-2)",
      }}
    >
      {children}
    </Link>
  );
}
