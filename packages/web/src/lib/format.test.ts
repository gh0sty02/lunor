import assert from "node:assert/strict";
import { test } from "node:test";
import { repoPathContext } from "./format.js";

test("repoPathContext shows the parent folder without repeating the repo name", () => {
  assert.equal(
    repoPathContext("/home/ghosty/repository/lunor", "lunor"),
    "repository",
  );
});

test("repoPathContext includes the grandparent for repeated repo names", () => {
  const repos = [
    { name: "app", path: "/work/client/app" },
    { name: "app", path: "/archive/client/app" },
    { name: "api", path: "/work/server/api" },
  ];

  assert.equal(
    repoPathContext(repos[0].path, repos[0].name, repos),
    "work / client",
  );
  assert.equal(
    repoPathContext(repos[1].path, repos[1].name, repos),
    "archive / client",
  );
  assert.equal(repoPathContext(repos[2].path, repos[2].name, repos), "server");
});

test("repoPathContext falls back to a shortened path when no parent exists", () => {
  assert.equal(repoPathContext("/lunor", "lunor"), "/lunor");
});
