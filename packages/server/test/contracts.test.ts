import { CreateScanFolderBody, ScanFolder } from "@lunor/shared";
import { describe, expect, it } from "vitest";

describe("contracts", () => {
  it("rejects a relative path", () => {
    expect(CreateScanFolderBody.safeParse({ path: "projects" }).success).toBe(
      false,
    );
  });
  it("accepts an absolute path", () => {
    expect(
      CreateScanFolderBody.safeParse({ path: "/home/x/projects" }).success,
    ).toBe(true);
  });
  it("parses a scan folder row", () => {
    expect(
      ScanFolder.safeParse({
        id: "0192aaaa-aaaa-7aaa-aaaa-aaaaaaaaaaaa",
        path: "/p",
        isEnabled: true,
        createdAt: "2026-07-06T00:00:00Z",
        updatedAt: "2026-07-06T00:00:00Z",
        lastScannedAt: null,
        repoCount: 0,
      }).success,
    ).toBe(true);
  });
});
