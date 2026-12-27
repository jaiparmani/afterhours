import { test } from "node:test";
import assert from "node:assert/strict";
import { envelope, addMark, setLoop } from "./waveform.mjs";
test("waveform captures negative peaks and normalizes silence safely", () => {
  assert.deepEqual([...envelope([0, -1, 0, 2, 0, 0], 3)], [0.5, 1, 0]);
  assert.deepEqual([...envelope([0, 0], 2)], [0, 0]);
});
test("timestamps stay sorted and nearby duplicates are ignored", () => {
  assert.deepEqual(addMark([1, 4], 3), [1, 3, 4]);
  assert.deepEqual(addMark([1, 4], 4.1), [1, 4]);
});
test("A and B can be selected in either order with a minimum interval", () => {
  assert.deepEqual(setLoop([], 5), [5]);
  assert.deepEqual(setLoop([5], 4.9), [5]);
  assert.deepEqual(setLoop([5], 2), [2, 5]);
  assert.deepEqual(setLoop([2, 5], 3), []);
});
