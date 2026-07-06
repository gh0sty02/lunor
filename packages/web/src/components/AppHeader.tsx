import type { ScanStatusT } from "@lunor/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import { api } from "../api/client.js";
import { FolderManager } from "./FolderManager.js";
import { toast } from "./Toaster.js";

export function AppHeader({ title }: { title: string }) {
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
    <header
      className="sticky top-0 z-30 border-b border-[var(--border)] bg-[color:var(--bg)]/94 backdrop-blur-sm"
      style={{ minHeight: "var(--header-h)" }}
    >
      <div className="mx-auto flex min-h-[var(--header-h)] max-w-[1400px] items-center justify-between gap-6 px-6">
        <div className="flex min-w-0 items-center gap-6">
          <div className="min-w-0">
            <p
              className="text-[11px] font-medium tracking-[0.08em] uppercase"
              style={{ color: "var(--text-3)" }}
            >
              Lunor
            </p>
            <h1 className="truncate text-[18px] font-semibold leading-6">
              {title}
            </h1>
          </div>
          <nav className="flex items-center gap-2 text-[13px]">
            <NavLink to="/" active={pathname === "/"}>
              Dashboard
            </NavLink>
            <NavLink to="/cleanup" active={pathname === "/cleanup"}>
              Cleanup
            </NavLink>
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <FolderManager />
          <button
            type="button"
            title={isScanning ? "Scanning repos" : "Scan now"}
            className="inline-flex min-w-[104px] items-center justify-center gap-2 rounded-md border px-3 py-2 text-[13px] font-medium"
            style={{
              borderColor: isScanning ? "var(--border)" : "var(--accent)",
              background: isScanning ? "var(--surface-1)" : "var(--accent)",
              color: isScanning ? "var(--text-2)" : "var(--bg)",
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
              folder: "",
              repo: "",
            }
          : { repo: "" }
      }
      className="rounded-md px-3 py-2"
      style={{
        background: active ? "var(--surface-2)" : "transparent",
        color: active ? "var(--text-1)" : "var(--text-2)",
      }}
    >
      {children}
    </Link>
  );
}
