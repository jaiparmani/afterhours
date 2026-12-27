import { test } from "node:test";
import assert from "node:assert/strict";
import { playOrder } from "./order.mjs";
test("wrap only after the rest of the selection", () => {
  const order = Object.freeze(["a", "b", "c"]);
  assert.deepEqual(playOrder(order, "b", false), ["c", "a", "b"]);
  assert.deepEqual(playOrder(order, "external", false), order);
  assert.deepEqual(playOrder([], undefined, true), []);
  assert.deepEqual(playOrder(["a"], "a", true), ["a"]);
});
test("shuffle preserves every selection and delays the current song", () => {
  const ids = ["a", "b", "c", "d"];
  const next = playOrder(ids, "b", true);
  assert.equal(next.at(-1), "b");
  assert.deepEqual(next.sort(), ids);
});
