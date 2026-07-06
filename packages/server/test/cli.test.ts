import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseArgs } from "../src/cli.js";

describe("parseArgs", () => {
  it("defaults", () => {
    expect(parseArgs([])).toEqual({
      port: 3333,
      open: true,
      dbPath: join(homedir(), ".config", "lunor", "lunor.db"),
    });
  });
  it("overrides", () => {
    const r = parseArgs(["--port", "4000", "--db", "/tmp/x.db", "--no-open"]);
    expect(r).toEqual({ port: 4000, dbPath: "/tmp/x.db", open: false });
  });
});
