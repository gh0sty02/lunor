import { opendir, stat } from "node:fs/promises";
import { basename, join } from "node:path";

export type DiscoveredRepo = {
  path: string;
  name: string;
  stackMarkers: string[];
  lastModifiedAt: string;
};

const SKIP = new Set([
  "node_modules",
  ".venv",
  "venv",
  ".next",
  "dist",
  "build",
  "target",
  ".git",
  ".cache",
  "__pycache__",
]);

const MARKERS: Record<string, string> = {
  "package.json": "node",
  "pyproject.toml": "python",
  "requirements.txt": "python",
  "Cargo.toml": "rust",
  "go.mod": "go",
  "pom.xml": "java",
  "build.gradle": "java",
  Gemfile: "ruby",
  "composer.json": "php",
};

async function detectMarkers(repoPath: string): Promise<string[]> {
  const found = new Set<string>();
  for (const [file, marker] of Object.entries(MARKERS)) {
    try {
      await stat(join(repoPath, file));
      found.add(marker);
    } catch {}
  }
  return [...found].sort();
}

export async function discoverRepos(
  root: string,
  opts: {
    maxDepth?: number;
    ignore?: string[];
    shouldCancel?: () => boolean;
  } = {},
) {
  const maxDepth = opts.maxDepth ?? 6;
  const ignore = new Set([...SKIP, ...(opts.ignore ?? [])]);
  const repos: DiscoveredRepo[] = [];
  const warnings: string[] = [];
  const queue: Array<{ dir: string; depth: number }> = [
    { dir: root, depth: 0 },
  ];

  while (queue.length > 0) {
    if (opts.shouldCancel?.()) break;
    const next = queue.shift();
    if (!next) continue;
    const { dir, depth } = next;
    let entries: Awaited<ReturnType<typeof opendir>>;
    try {
      entries = await opendir(dir);
    } catch (e) {
      warnings.push(`Cannot read ${dir}: ${(e as Error).message}`);
      continue;
    }
    const subdirs: string[] = [];
    let isRepo = false;
    for await (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      if (entry.name === ".git") isRepo = true;
      else if (!ignore.has(entry.name)) subdirs.push(join(dir, entry.name));
    }
    if (isRepo) {
      const s = await stat(dir);
      repos.push({
        path: dir,
        name: basename(dir),
        stackMarkers: await detectMarkers(dir),
        lastModifiedAt: s.mtime.toISOString(),
      });
      continue;
    }
    if (depth < maxDepth)
      for (const d of subdirs) queue.push({ dir: d, depth: depth + 1 });
  }
  return { repos, warnings };
}
