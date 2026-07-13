import type { ScanFolderT } from "@lunor/shared";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, ServerOff } from "lucide-react";
import { api } from "./api/client.js";
import { Dashboard } from "./screens/Dashboard.js";
import { Onboarding } from "./screens/Onboarding.js";

export function App() {
  const folders = useQuery({
    queryKey: ["scan-folders"],
    queryFn: () => api<ScanFolderT[]>("/api/scan-folders"),
  });
  if (folders.isLoading) return null;
  if (folders.isError) return <ServerError onRetry={() => folders.refetch()} />;
  return folders.data?.length === 0 ? <Onboarding /> : <Dashboard />;
}

export function ServerError({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="server-error-shell">
      <section className="server-error-panel" role="alert">
        <ServerOff size={22} aria-hidden="true" />
        <h1>Cannot reach the Lunor server</h1>
        <p>
          We tried <code>http://localhost:3333</code>. Start the local server
          and retry.
        </p>
        <button type="button" className="btn btn-ghost" onClick={onRetry}>
          <RefreshCw size={14} /> Retry
        </button>
      </section>
    </main>
  );
}
