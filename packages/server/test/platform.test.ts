import { describe, expect, it } from "vitest";
import {
  browseRoots,
  defaultTemplates,
  detectPlatform,
} from "../src/services/platform.js";

describe("platform", () => {
  it("detects wsl from proc version", () => {
    expect(
      detectPlatform({
        platform: "linux",
        procVersion: "Linux version 5.15.153.1-microsoft-standard-WSL2",
      }),
    ).toBe("wsl");
    expect(
      detectPlatform({
        platform: "linux",
        procVersion: "Linux version 6.8.0-generic",
      }),
    ).toBe("linux");
    expect(detectPlatform({ platform: "win32" })).toBe("win32");
  });

  it("provides templates per platform", () => {
    expect(defaultTemplates("linux").editorCommand).toBe('code "{path}"');
    expect(defaultTemplates("win32").terminalCommand).toBe('wt -d "{path}"');
    expect(defaultTemplates("linux").fileManagerCommand).toBe(
      'xdg-open "{path}"',
    );
    expect(defaultTemplates("win32").fileManagerCommand).toBe(
      'explorer.exe "{path}"',
    );
  });

  it("browse roots include home always", () => {
    expect(browseRoots("linux", "/home/x")).toEqual(["/home/x"]);
  });
});
