import { useMutation, useQueryClient } from "@tanstack/react-query";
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
    mutationFn: (p: string) =>
      api("/api/scan-folders", {
        method: "POST",
        body: JSON.stringify({ path: p }),
      }),
    onSuccess: (_d, p) => {
      setAdded((a) => [...a, p]);
      setPath("");
      setError(null);
    },
    onError: (e) => setError(e.message),
  });
  const start = useMutation({
    mutationFn: () => api("/api/scan-folders/scan-all", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["scan-folders"] }),
  });

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-8 px-6">
      <h1 className="text-4xl font-semibold tracking-tight max-w-3xl text-center">
        Choose folders where Lunor should look for code repositories.
      </h1>
      <form
        className="flex gap-2 w-full max-w-xl"
        onSubmit={(e) => {
          e.preventDefault();
          if (path) add.mutate(path);
        }}
      >
        <input
          ref={inputRef}
          value={path}
          onChange={(e) => setPath(e.target.value)}
          placeholder="/home/you/projects"
          className="flex-1 rounded-md px-3 py-2 font-mono text-sm"
          style={{
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
          }}
        />
        <button
          type="submit"
          className="rounded-md px-4 py-2 font-medium"
          style={{ background: "var(--accent)", color: "var(--bg)" }}
        >
          Add Folder
        </button>
      </form>
      {error && (
        <p className="text-sm" style={{ color: "var(--warn)" }}>
          {error}
        </p>
      )}
      {added.length > 0 && (
        <>
          <ul className="font-mono text-sm" style={{ color: "var(--text-2)" }}>
            {added.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => start.mutate()}
            className="rounded-md px-6 py-2.5 font-medium"
            style={{ background: "var(--accent)", color: "var(--bg)" }}
          >
            Start Scan
          </button>
        </>
      )}
    </main>
  );
}
