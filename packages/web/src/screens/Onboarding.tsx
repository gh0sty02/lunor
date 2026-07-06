import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../api/client.js";

export function Onboarding() {
  const qc = useQueryClient();
  const [path, setPath] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const add = useMutation({
    mutationFn: (folderPath: string) =>
      api("/api/scan-folders", {
        method: "POST",
        body: JSON.stringify({ path: folderPath }),
      }),
    onSuccess: (_data, folderPath) => {
      setAdded((current) => [...current, folderPath]);
      setPath("");
      setError(null);
    },
    onError: (error) => setError(error.message),
  });
  const start = useMutation({
    mutationFn: () => api("/api/scan-folders/scan-all", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["scan-folders"] }),
  });

  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-12">
      <section className="surface-pop w-full max-w-2xl rounded-[10px] bg-[var(--surface-1)] p-8">
        <p
          className="text-xs font-medium tracking-[0.08em] uppercase"
          style={{ color: "var(--text-3)" }}
        >
          Lunor
        </p>
        <h1 className="mt-3 max-w-2xl text-4xl font-semibold tracking-tight">
          Add a scan folder to start indexing local repos.
        </h1>
        <p className="mt-3 max-w-xl text-sm" style={{ color: "var(--text-2)" }}>
          Lunor will watch each scan folder, discover Git repos, and build the
          dashboard from there.
        </p>
        <form
          className="mt-8 flex w-full gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (path.trim()) add.mutate(path.trim());
          }}
        >
          <input
            ref={inputRef}
            value={path}
            onChange={(event) => setPath(event.target.value)}
            placeholder="/home/you/projects"
            className="flex-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 font-mono text-sm hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            title="Add folder"
            className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2.5 font-medium text-[var(--bg)] disabled:opacity-60"
            disabled={add.isPending}
          >
            {add.isPending ? (
              <LoaderCircle size={15} className="animate-spin" />
            ) : (
              <Plus size={15} />
            )}
            Add folder
          </button>
        </form>
        {error ? (
          <p className="mt-3 text-sm" style={{ color: "var(--warn)" }}>
            {error}
          </p>
        ) : null}
        {added.length > 0 ? (
          <>
            <ul
              className="mt-6 space-y-2 font-mono text-sm"
              style={{ color: "var(--text-2)" }}
            >
              {added.map((entry) => (
                <li key={entry}>{entry}</li>
              ))}
            </ul>
            <button
              type="button"
              title="Scan now"
              onClick={() => start.mutate()}
              className="mt-6 rounded-md bg-[var(--accent)] px-6 py-2.5 font-medium text-[var(--bg)] disabled:opacity-60"
              disabled={start.isPending}
            >
              {start.isPending ? "Scanning" : "Scan now"}
            </button>
          </>
        ) : null}
      </section>
    </main>
  );
}
