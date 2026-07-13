import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export type Platform = "linux" | "wsl" | "darwin" | "win32";

export function detectPlatform(env?: {
  platform?: string;
  procVersion?: string;
}): Platform {
  const platform = env?.platform ?? process.platform;
  if (platform === "win32") return "win32";
  if (platform === "darwin") return "darwin";

  let procVersion = env?.procVersion;
  if (procVersion === undefined) {
    try {
      procVersion = readFileSync("/proc/version", "utf8");
    } catch {
      procVersion = "";
    }
  }

  return /microsoft/i.test(procVersion) ? "wsl" : "linux";
}

export function defaultTemplates(platform: Platform) {
  return {
    editorCommand: 'code "{path}"',
    terminalCommand:
      platform === "win32"
        ? 'wt -d "{path}"'
        : 'x-terminal-emulator --working-directory="{path}"',
    fileManagerCommand:
      platform === "win32" ? 'explorer.exe "{path}"' : 'xdg-open "{path}"',
  };
}

export function browseRoots(platform: Platform, home: string): string[] {
  const roots = [home];

  if (platform === "wsl") {
    try {
      for (const entry of readdirSync("/mnt", { withFileTypes: true })) {
        if (entry.isDirectory()) roots.push(join("/mnt", entry.name));
      }
    } catch {}
  }

  if (platform === "win32") {
    for (const letter of "CDEFGH") {
      try {
        readdirSync(`${letter}:\\`);
        roots.push(`${letter}:\\`);
      } catch {}
    }
  }

  return roots;
}
