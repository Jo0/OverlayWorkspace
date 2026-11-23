// Channel smoothing (Channel.smoothed / boxAverage in src/core/session.js) and
// frame.value(ref, smoothing).

import { test } from "node:test";
import assert from "node:assert/strict";
import { Channel, Session, boxAverage } from "../src/core/session.js";
import { makeFrame } from "../src/core/frame.js";

const chan = (times, values, info = {}) => new Channel({ id: "x", name: "x", role: "lat_g", dimension: "acceleration", unit: "G", source: "test", ...info }, Float64Array.from(times), Float64Array.from(values));

test("a moving average of a straight line is the line", () => {
  const t = [0, 0.1, 0.25, 0.3, 0.6, 0.65, 1];
  const out = boxAverage(Float64Array.from(t), Float64Array.from(t.map((x) => 2 * x + 1)), 0.2);
  // Away from the ends the centered window is symmetric, so nothing moves.
  for (const i of [2, 3, 4]) assert.ok(Math.abs(out[i] - (2 * t[i] + 1)) < 1e-9, `${i}: ${out[i]}`);
});

test("smoothing calms jitter without delaying the signal", () => {
  const T = [], V = [], clean = [];
  for (let i = 0; i < 2000; i++) {
    const t = i / 50;
    T.push(t);
    clean.push(Math.sin(t)); // a slow 0.16 Hz swing
    V.push(Math.sin(t) + (i % 2 ? 0.2 : -0.2)); // plus 25 Hz jitter
  }
  const ch = chan(T, V).smoothed(0.2);
  let worst = 0;
  for (let i = 20; i < 1980; i++) worst = Math.max(worst, Math.abs(ch.values[i] - clean[i]));
  assert.ok(worst < 0.01, `worst ${worst}`);
  // Peaks stay where they were: no lag.
  const peak = (vs) => vs.indexOf(Math.max(...vs.slice(0, 200)));
  assert.equal(peak([...ch.values]), peak(clean));
});

test("never averages across a gap or a missing value", () => {
  const ch = chan([0, 0.05, 0.1, 5, 5.05, 5.1, 5.15], [1, 1, 1, 9, 9, NaN, 9]);
  const s = ch.smoothed(1);
  assert.deepEqual([...s.values.slice(0, 3)], [1, 1, 1]);
  assert.deepEqual([s.values[3], s.values[4]], [9, 9]);
  assert.ok(Number.isNaN(s.values[5]));
  assert.equal(s.values[6], 9);
});

test("smoothed copies are cached; 0 is off; gears are never averaged", () => {
  const ch = chan([0, 1, 2, 3], [0, 10, 0, 10]);
  assert.equal(ch.smoothed(0.5), ch.smoothed(0.5));
  assert.equal(ch.smoothed(0), ch);
  const gear = chan([0, 1, 2, 3], [1, 2, 3, 4], { id: "gear", role: "gear" });
  const s = new Session({ channels: [ch, gear] });
  const f = makeFrame(s, null, 1, new Map());
  assert.equal(f.value("@lat_g"), 10);
  assert.ok(f.value("@lat_g", 1) < 10);
  assert.equal(f.value("@gear", 1), 2);
  assert.equal(f.channel("@gear", 1), gear);
});
