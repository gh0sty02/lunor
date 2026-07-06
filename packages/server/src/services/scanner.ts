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

const OPENDIR_BUFFER_SIZE = 512;

export async function discoverRepos(
  root: string,
  opts: {
    maxDepth?: number;
    ignore?: string[];
    shouldCancel?: () => boolean;
    concurrency?: number;
  } = {},
) {
  const maxDepth = opts.maxDepth ?? 6;
  const ignore = new Set([...SKIP, ...(opts.ignore ?? [])]);
  const concurrency = Math.max(1, opts.concurrency ?? 8);
  const repos: DiscoveredRepo[] = [];
  const warnings: string[] = [];
  const queue: Array<{ dir: string; depth: number }> = [
    { dir: root, depth: 0 },
  ];
  let cursor = 0;
  let active = 0;

  async function processDir(item: { dir: string; depth: number }) {
    const { dir, depth } = item;
    let entries: Awaited<ReturnType<typeof opendir>>;
    try {
      entries = await opendir(dir, { bufferSize: OPENDIR_BUFFER_SIZE });
    } catch (e) {
      warnings.push(`Cannot read ${dir}: ${(e as Error).message}`);
      return;
    }

    const subdirs: string[] = [];
    const markerFiles = new Set<string>();
    let isRepo = false;

    for await (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (entry.name === ".git") isRepo = true;
        else if (!ignore.has(entry.name)) subdirs.push(join(dir, entry.name));
        continue;
      }
      if (entry.isFile() && Object.hasOwn(MARKERS, entry.name)) {
        markerFiles.add(entry.name);
      }
    }

    if (isRepo) {
      const s = await stat(dir);
      const stackMarkers = [...markerFiles]
        .map((file) => MARKERS[file])
        .filter((marker): marker is string => marker !== undefined);
      repos.push({
        path: dir,
        name: basename(dir),
        stackMarkers: [...new Set(stackMarkers)].sort(),
        lastModifiedAt: s.mtime.toISOString(),
      });
      return;
    }

    if (depth < maxDepth) {
      for (const d of subdirs) queue.push({ dir: d, depth: depth + 1 });
    }
  }

  async function worker() {
    while (true) {
      if (opts.shouldCancel?.()) return;
      if (cursor >= queue.length) {
        if (active === 0) return;
        await new Promise<void>((resolve) => setImmediate(resolve));
        continue;
      }

      const item = queue[cursor++];
      if (!item) continue;
      active++;
      try {
        await processDir(item);
      } finally {
        active--;
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return { repos, warnings };
}
