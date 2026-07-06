import assert from "node:assert/strict";
import { test } from "node:test";
import { restoreVirtualScrollTop } from "./virtualScroll.js";

test("restoreVirtualScrollTop restores the saved scroll offset once", () => {
  const element = { scrollTop: 0 };
  const saved = { current: 148 };

  restoreVirtualScrollTop(element, saved);

  assert.equal(element.scrollTop, 148);
  assert.equal(saved.current, null);
});

test("restoreVirtualScrollTop leaves the element alone without a saved offset", () => {
  const element = { scrollTop: 64 };
  const saved = { current: null };

  restoreVirtualScrollTop(element, saved);

  assert.equal(element.scrollTop, 64);
});
