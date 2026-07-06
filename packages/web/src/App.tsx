import type { ScanFolderT } from "@lunor/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api/client.js";
import { Dashboard } from "./screens/Dashboard.js";
import { Onboarding } from "./screens/Onboarding.js";

export function App() {
  const folders = useQuery({
    queryKey: ["scan-folders"],
    queryFn: () => api<ScanFolderT[]>("/api/scan-folders"),
  });
  if (folders.isLoading) return null;
  if (folders.isError)
    return (
      <p className="p-6" style={{ color: "var(--danger)" }}>
        Cannot reach the Lunor server.
      </p>
    );
  return folders.data?.length === 0 ? <Onboarding /> : <Dashboard />;
}
