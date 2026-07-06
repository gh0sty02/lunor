import { opendir, stat } from "node:fs/promises";
import { basename, join } from "node:path";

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

export async function dirSize(
  path: string,
  shouldCancel?: () => boolean,
): Promise<number> {
  let total = 0;
  const stack = [path];

  while (stack.length > 0) {
    if (shouldCancel?.()) break;
    const dir = stack.pop();
    if (!dir) continue;

    let entries: Awaited<ReturnType<typeof opendir>>;
    try {
      entries = await opendir(dir);
    } catch {
      continue;
    }

    for await (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        try {
          total += (await stat(full)).size;
        } catch {}
      }
    }
  }

  return total;
}

async function listDirs(path: string): Promise<string[]> {
  try {
    const out: string[] = [];
    const entries = await opendir(path);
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

  for (const dir of scanTargets) {
    for (const child of await listDirs(dir)) {
      const name = basename(child);
      if (DEP_SET.has(name)) {
        found.push({ path: child, type: name });
        continue;
      }
      for (const grandchild of await listDirs(child)) {
        const grandchildName = basename(grandchild);
        if (DEP_SET.has(grandchildName)) {
          found.push({ path: grandchild, type: grandchildName });
        }
      }
    }
  }

  return found;
}
