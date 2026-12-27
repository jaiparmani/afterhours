import test from "node:test";
import assert from "node:assert/strict";
import { profile, historyOf } from "./profile.mjs";
import { analyze, flow } from "./sound.mjs";
const now = Date.now(),
  day = 86400000;
const event = {
  idTrack: "one",
  title: "One",
  artist: "A",
  localHour: 23,
  startedAt: now,
  listenedSeconds: 90,
  duration: 100,
  sound: { energy: 0.6, bpm: 120, key: "G" },
};
test("no play means no invented signature", () => {
  const p = profile([], 30, now);
  for (const k of ["peak", "bpm", "energy", "key", "night", "replay"])
    assert.equal(p[k], null);
  assert.equal(p.plays, 0);
});
test("profiles weight minutes and exclude guessed features", () => {
  const p = profile(
    [
      event,
      {
        ...event,
        idTrack: "two",
        localHour: 1,
        listenedSeconds: 10,
        sound: { estimated: true, bpm: 45 },
      },
    ],
    7,
    now,
  );
  assert.equal(p.seconds, 100);
  assert.equal(p.measured, 90);
  assert.equal(p.bpm, 120);
  assert.equal(p.finished, 1);
  assert.equal(p.peak, 23);
});
test("periods never count boundary plays twice", () => {
  const p = historyOf(
    [
      event,
      { ...event, startedAt: now - 7 * day },
      { ...event, startedAt: now - 9 * day },
    ],
    7,
    now,
  );
  assert.equal(p.current.plays, 2);
  assert.equal(p.previous.plays, 1);
});
test("traits wait for five starts and reflect late repeat listening", () => {
  const p = profile(Array(5).fill(event), 0, now);
  assert.equal(p.replay, 0.8);
  assert.deepEqual(p.traits, ["Night owl", "On repeat", "Full-track listener"]);
});
test("onset analysis distinguishes a synthetic 120 bpm pulse from silence", () => {
  const x = new Float32Array(12000 * 8);
  assert.deepEqual(analyze(x, 12000), {});
  for (let i = 0; i < x.length; i += 6000) x.fill(0.75, i, i + 80);
  assert.equal(analyze(x, 12000).bpm, 120);
});
test("workout ordering starts near the chosen tempo and excludes unknowns", () => {
  const t = [
    { bpm: 90, energy: 0.6, root: 3 },
    { bpm: 135, energy: 0.4, root: 8 },
    {},
  ];
  assert.deepEqual(
    flow(t, (x) => x, 135),
    [t[1], t[0]],
  );
});
