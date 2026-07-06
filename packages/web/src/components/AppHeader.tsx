import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { FolderManager } from "./FolderManager.js";

export function AppHeader({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <header
      className="relative z-50 flex items-center justify-between px-6 py-5"
      style={{
        borderBottom: "1px solid var(--border)",
        background: "var(--bg)",
      }}
    >
      <div className="mx-auto flex w-full max-w-[1400px] items-center justify-between">
        <div>
          <p
            className="text-xs uppercase tracking-[0.22em]"
            style={{ color: "var(--text-2)" }}
          >
            Lunor
          </p>
          <h1 className="text-xl font-semibold">{title}</h1>
        </div>
        <div className="flex items-center gap-4">
          <nav className="flex items-center gap-4 text-sm">
            <Link
              to="/"
              search={{
                q: "",
                filter: "all",
                sort: "recently-modified",
                folder: "",
                repo: "",
              }}
              style={{
                color: pathname === "/" ? "var(--accent)" : "var(--text-2)",
              }}
            >
              Dashboard
            </Link>
            <Link
              to="/cleanup"
              search={{ repo: "" }}
              style={{
                color:
                  pathname === "/cleanup" ? "var(--accent)" : "var(--text-2)",
              }}
            >
              Cleanup
            </Link>
          </nav>
          <FolderManager />
          <div className="flex w-[124px] justify-end">{action}</div>
        </div>
      </div>
    </header>
  );
}
