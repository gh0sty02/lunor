import { spawn } from "node:child_process";
import { opendir, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { mapWithConcurrency } from "./concurrency.js";
import { detectPlatform } from "./platform.js";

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
const LOCKFILES = [
  "package-lock.json",
  "pnpm-lock.yaml",
  "bun.lockb",
  "poetry.lock",
  "Cargo.lock",
] as const;
let duAvailable: boolean | null = null;

export function parseDuOutput(output: string, mac = false): number {
  const line = output.trim().split(/\r?\n/).find(Boolean);
  if (!line) return 0;
  const value = Number.parseInt(line.split(/\s+/u, 1)[0] ?? "", 10);
  if (!Number.isFinite(value)) return 0;
  return mac ? value * 1024 : value;
}

export async function readMtime(path: string): Promise<number | null> {
  try {
    return Math.trunc((await stat(path)).mtimeMs);
  } catch {
    return null;
  }
}

export async function lockfileMtime(repoPath: string): Promise<number | null> {
  const mtimes = await Promise.all(
    LOCKFILES.map((name) => readMtime(join(repoPath, name))),
  );
  const present = mtimes.filter((value): value is number => value !== null);
  return present.length > 0 ? Math.max(...present) : null;
}

export function canReuseRepoSize(
  cached: {
    sizedAt: string | null;
    rootMtimeMs: number | null;
    lockfileMtimeMs: number | null;
  },
  current: { rootMtimeMs: number | null; lockfileMtimeMs: number | null },
) {
  return Boolean(
    cached.sizedAt &&
      cached.rootMtimeMs !== null &&
      cached.rootMtimeMs === current.rootMtimeMs &&
      cached.lockfileMtimeMs === current.lockfileMtimeMs,
  );
}

export function canReuseDependencySize(
  cached: { rootMtimeMs: number | null; sizeBytes: number | null },
  currentRootMtimeMs: number | null,
) {
  return (
    cached.rootMtimeMs !== null &&
    cached.rootMtimeMs === currentRootMtimeMs &&
    cached.sizeBytes !== null
  );
}

async function hasDu() {
  if (duAvailable !== null) return duAvailable;
  if (detectPlatform() === "win32") {
    duAvailable = false;
    return false;
  }
  duAvailable = await new Promise<boolean>((resolve) => {
    const child = spawn("du", ["--version"]);
    child.once("error", () => resolve(false));
    child.once("close", (code) => resolve(code === 0 || code === 1));
  });
  return duAvailable;
}

async function duSize(path: string, shouldCancel?: () => boolean) {
  const mac = detectPlatform() === "darwin";
  const args = mac ? ["-sk", path] : ["-sb", path];
  if (shouldCancel?.()) return 0;
  return new Promise<number>((resolve, reject) => {
    const child = spawn("du", args);
    let output = "";
    let error = "";
    child.stdout.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      error += chunk.toString();
    });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0 || code === 1) resolve(parseDuOutput(output, mac));
      else
        reject(
          new Error(error.trim() || `du exited with ${code ?? "unknown"}`),
        );
    });
  });
}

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
  cachedDepSizes: Map<string, number> = new Map(),
): Promise<{ totalBytes: number; depSizes: Map<string, number> }> {
  const depSizes = new Map<string, number>(depFolders.map((d) => [d.path, 0]));
  const uncached = depFolders.filter(
    (folder) => !cachedDepSizes.has(folder.path),
  );
  if (await hasDu()) {
    const totalBytes = await duSize(repoPath, shouldCancel);
    const measured = await mapWithConcurrency(
      uncached,
      8,
      async (folder) =>
        [folder.path, await duSize(folder.path, shouldCancel)] as const,
    );
    for (const [path, size] of measured) depSizes.set(path, size);
    for (const [path, size] of cachedDepSizes) depSizes.set(path, size);
    return { totalBytes, depSizes };
  }
  const totalBytes = await dirSize(repoPath, shouldCancel);
  const measured = await mapWithConcurrency(
    uncached,
    8,
    async (folder) =>
      [folder.path, await dirSize(folder.path, shouldCancel)] as const,
  );
  for (const [path, size] of measured) depSizes.set(path, size);
  for (const [path, size] of cachedDepSizes) depSizes.set(path, size);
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
