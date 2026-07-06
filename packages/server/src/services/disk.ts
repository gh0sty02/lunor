import { opendir, stat } from "node:fs/promises";
import { basename, join, sep } from "node:path";
import { mapWithConcurrency } from "./concurrency.js";

export const DEP_TYPES = [
  "node_modules",
  ".venv",
  "venv",
  "__pycache__",
  ".next",
  "dist",
  "build",
  "target",
  ".turbo",
  ".cache",
  "coverage",
  ".pytest_cache",
  ".mypy_cache",
  ".parcel-cache",
  ".nuxt",
  ".output",
  "vendor",
] as const;

const DEP_SET = new Set<string>(DEP_TYPES);
const STAT_CONCURRENCY = 32;
const OPENDIR_BUFFER_SIZE = 1024;

async function* walkFiles(
  root: string,
  shouldCancel?: () => boolean,
): AsyncGenerator<string[]> {
  const stack = [root];
  while (stack.length > 0) {
    if (shouldCancel?.()) return;
    const dir = stack.pop();
    if (!dir) continue;

    let entries: Awaited<ReturnType<typeof opendir>>;
    try {
      entries = await opendir(dir, { bufferSize: OPENDIR_BUFFER_SIZE });
    } catch {
      continue;
    }

    const files: string[] = [];
    for await (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        files.push(full);
      }
    }
    if (files.length > 0) yield files;
  }
}

async function statSizes(files: string[]): Promise<number[]> {
  return mapWithConcurrency(files, STAT_CONCURRENCY, async (file) => {
    try {
      return (await stat(file)).size;
    } catch {
      return 0;
    }
  });
}

export async function dirSize(
  path: string,
  shouldCancel?: () => boolean,
): Promise<number> {
  let total = 0;
  for await (const files of walkFiles(path, shouldCancel)) {
    const sizes = await statSizes(files);
    for (const size of sizes) total += size;
  }
  return total;
}

export async function sizeRepoAndDeps(
  repoPath: string,
  depFolders: { path: string; type: string }[],
  shouldCancel?: () => boolean,
): Promise<{ totalBytes: number; depSizes: Map<string, number> }> {
  const depSizes = new Map<string, number>(depFolders.map((d) => [d.path, 0]));
  const depPaths = [...depSizes.keys()];
  let totalBytes = 0;

  for await (const files of walkFiles(repoPath, shouldCancel)) {
    const sizes = await statSizes(files);
    for (let i = 0; i < files.length; i++) {
      const size = sizes[i];
      const file = files[i];
      if (size === undefined || file === undefined) continue;
      totalBytes += size;
      const owner = depPaths.find(
        (depPath) => file === depPath || file.startsWith(depPath + sep),
      );
      if (owner !== undefined) {
        depSizes.set(owner, (depSizes.get(owner) ?? 0) + size);
      }
    }
  }

  return { totalBytes, depSizes };
}

async function listDirs(path: string): Promise<string[]> {
  try {
    const out: string[] = [];
    const entries = await opendir(path, { bufferSize: OPENDIR_BUFFER_SIZE });
    for await (const entry of entries) {
      if (entry.isDirectory() && !entry.isSymbolicLink()) {
        out.push(join(path, entry.name));
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function detectDepFolders(repoPath: string) {
  const found: { path: string; type: string }[] = [];
  const level1 = await listDirs(repoPath);
  const scanTargets: string[] = [];

  for (const dir of level1) {
    const name = basename(dir);
    if (name === ".git") continue;
    if (DEP_SET.has(name)) {
      found.push({ path: dir, type: name });
    } else {
      scanTargets.push(dir);
    }
  }

  const level2Lists = await mapWithConcurrency(scanTargets, 16, (dir) =>
    listDirs(dir),
  );

  const grandchildTargets: string[] = [];
  for (const children of level2Lists) {
    for (const child of children) {
      const name = basename(child);
      if (DEP_SET.has(name)) {
        found.push({ path: child, type: name });
      } else {
        grandchildTargets.push(child);
      }
    }
  }

  const level3Lists = await mapWithConcurrency(grandchildTargets, 16, (dir) =>
    listDirs(dir),
  );

  for (const grandchildren of level3Lists) {
    for (const grandchild of grandchildren) {
      const name = basename(grandchild);
      if (DEP_SET.has(name)) {
        found.push({ path: grandchild, type: name });
      }
    }
  }

  return found;
}
