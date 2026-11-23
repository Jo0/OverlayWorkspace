// Sectors, run comparison and ghost position (src/core/runs.js) on synthetic runs.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Channel, Session } from "../src/core/session.js";
import { Timing, distanceAtTime, timeAtDistance } from "../src/core/timing.js";
import { ghostTime, realComparison, sectorStatus, sectorTable, sectorTimes } from "../src/core/runs.js";

/**
 * Three 100 m runs, each two 50 m halves at steady speed, 5 s apart:
 *   run 1: 10 + 10 s, run 2: 11 + 8 s, run 3: 9.5 + 9 s.
 */
function runs() {
  const halves = [[10, 10], [11, 8], [9.5, 9]];
  const T = [], D = [], laps = [];
  let t = 1_700_000_000, d = 0;
  const push = () => { T.push(t); D.push(d); };
  halves.forEach(([a, b], i) => {
    t += 5; push(); // parked between runs
    const start = t;
    for (const [len, dur] of [[50, a], [50, b]]) {
      for (let k = 1; k <= 20; k++) { t += dur / 20; d += len / 20; push(); }
    }
    laps.push({ number: i + 1, start, end: t, fragment: 1 });
  });
  const ch = new Channel({ id: "distance", name: "distance", role: "distance", dimension: "distance", unit: "m", source: "test", maxGap: 10 }, Float64Array.from(T), Float64Array.from(D));
  return new Session({ channels: [ch], laps, fragments: [{ id: 1, start: T[0], end: t }] });
}

test("distanceAtTime undoes timeAtDistance", () => {
  const e = new Timing(runs());
  const p = e.profile(e.session.laps[1]);
  for (const d of [0, 12.5, 50, 77, 100]) assert.ok(Math.abs(distanceAtTime(p, timeAtDistance(p, d)) - d) < 1e-6, String(d));
});

test("sector times and the timing-screen colors", () => {
  const e = new Timing(runs());
  const [r1, r2, r3] = e.session.laps;
  const close = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-4);
  assert.ok(close(sectorTimes(e, r2, 2), [11, 8]));
  const tab = sectorTable(e, 2);
  assert.deepEqual([sectorStatus(tab, r1, 0), sectorStatus(tab, r1, 1)], ["improved", "improved"], "the first run improves on nothing");
  assert.deepEqual([sectorStatus(tab, r2, 0), sectorStatus(tab, r2, 1)], ["slower", "best"]);
  assert.deepEqual([sectorStatus(tab, r3, 0), sectorStatus(tab, r3, 1)], ["best", "slower"]);
  // Run 2 off course: it can't hold a best, so run 3's second half becomes the fastest.
  r2.result = { status: "oc" };
  const tab2 = sectorTable(e, 2);
  assert.equal(sectorStatus(tab2, r2, 1), "invalid");
  assert.equal(sectorStatus(tab2, r3, 1), "best");
});

test("a real run to compare with, never the run itself", () => {
  const e = new Timing(runs());
  const [r1, r2, r3] = e.session.laps;
  assert.equal(realComparison(e, "session", r1).cmp, r3);
  assert.deepEqual(realComparison(e, "session", r3), { cmp: r2, label: "2ND BEST" });
  assert.equal(realComparison(e, "so-far", r1), null);
  assert.equal(realComparison(e, "so-far", r3).cmp, r2);
  assert.equal(realComparison(e, "previous", r2).cmp, r1);
});

test("the ghost sits where this run was when it had covered what the comparison had", () => {
  const e = new Timing(runs());
  const [r1, , r3] = e.session.laps;
  // 9.5 s into a run, run 3 has covered 50 m; run 1 got there at 10 s.
  assert.ok(Math.abs(ghostTime(e, r3, r1, r1.start + 9.5) - (r1.start + 10)) < 1e-4);
});
