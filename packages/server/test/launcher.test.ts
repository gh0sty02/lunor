import { describe, expect, it } from "vitest";
import { parseTemplate } from "../src/services/launcher.js";

describe("parseTemplate", () => {
  it("substitutes {path} as a whole argument", () => {
    expect(parseTemplate('code "{path}"', "/a/b c")).toEqual({
      cmd: "code",
      args: ["/a/b c"],
    });
  });

  it("handles flag-embedded path", () => {
    expect(
      parseTemplate('ghostty --working-directory="{path}"', "/x y"),
    ).toEqual({
      cmd: "ghostty",
      args: ["--working-directory=/x y"],
    });
  });

  it("no shell metacharacters survive as syntax", () => {
    const result = parseTemplate(
      'code "{path}"',
      "/tmp/$(rm -rf ~); echo pwned",
    );
    expect(result.args).toEqual(["/tmp/$(rm -rf ~); echo pwned"]);
  });

  it("rejects empty template", () => {
    expect(() => parseTemplate("", "/x")).toThrow();
  });
});
