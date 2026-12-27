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

import { makeMix } from "./order.mjs";
test("mix alternates favorites and discoveries, then falls back to history", () => {
  const tracks = ["a", "b", "c", "d", "e"].map((id) => ({
    id,
    artist: id,
    demo: id === "e",
  }));
  assert.deepEqual(
    makeMix(tracks, new Set(["a", "b"]), ["a", "d"], 10, () => 0).map(
      (t) => t.id,
    ),
    ["a", "c", "b", "d"],
  );
  assert.equal(makeMix([], new Set(), []).length, 0);
  assert.equal(makeMix(tracks, new Set(), [], 2).length, 2);
});
