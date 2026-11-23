// Run-by-run views of lap timing, for the sector, lap list, ghost and
// comparison graph elements. Pure; built on Timing (src/core/timing.js).
//
// Sectors cut every lap into equal fractions of its own distance, as the
// delta and the theoretical best do, so a run that took a slightly longer
// line still splits at the same places.

import { counts } from "./results.js";
import { distanceAtTime, timeAtDistance } from "./timing.js";

/** Split times of `lap` into `n` equal-distance sectors, or null without a distance profile. */
export function sectorTimes(engine, lap, n) {
  const p = engine && lap ? engine.profile(lap) : null;
  if (!p || !(p.total > 0)) return null;
  const at = (k) => timeAtDistance(p, (k / n) * p.total);
  const out = [];
  for (let k = 0; k < n; k++) out.push(at(k + 1) - at(k));
  return out;
}

/** Time into `lap` at which each of its n sectors ends. */
export function sectorEnds(engine, lap, n) {
  const p = engine && lap ? engine.profile(lap) : null;
  if (!p || !(p.total > 0)) return null;
  return Array.from({ length: n }, (_, k) => timeAtDistance(p, ((k + 1) / n) * p.total));
}

/**
 * Every lap's sectors and the bests: { n, byLap: Map(lap → times), best: [k] }.
 * Only laps that can count as best (not skipped, OC, DNF...) set bests.
 */
export function sectorTable(engine, n) {
  const byLap = new Map();
  const best = new Array(n).fill(Infinity);
  const valid = new Set(engine.validLaps());
  for (const lap of engine.session.laps) {
    const s = sectorTimes(engine, lap, n);
    if (!s) continue;
    byLap.set(lap, s);
    if (valid.has(lap)) s.forEach((x, k) => { if (x < best[k]) best[k] = x; });
  }
  return { n, byLap, best, valid };
}

/**
 * How a finished sector compares, the usual timing-screen way:
 *   "best"     fastest of the whole session (purple)
 *   "improved" faster than every earlier run, but not the session's fastest (green)
 *   "slower"   slower than an earlier run (yellow)
 *   "invalid"  a run that can't count (skipped, off course, DNF...)
 */
export function sectorStatus(table, lap, k) {
  const s = table.byLap.get(lap);
  if (!s) return "invalid";
  if (!table.valid.has(lap)) return "invalid";
  const x = s[k];
  if (x <= table.best[k] + 1e-9) return "best";
  for (const [other, os] of table.byLap) {
    if (other !== lap && table.valid.has(other) && other.end <= lap.start && os[k] < x) return "slower";
  }
  return "improved";
}

/**
 * A real run to compare `lap` against for channel graphs (the theoretical best
 * has times but no speeds or positions). Modes: "session" (session best, or
 * the next best when watching it), "so-far" (best before this run),
 * "previous" (the run before). Returns { cmp, label } or null.
 */
export function realComparison(engine, mode, lap) {
  if (!engine || !lap) return null;
  const valid = engine.validLaps().filter((l) => l !== lap);
  const byTime = (a, b) => engine.countedTime(a) - engine.countedTime(b);
  let cmp = null, label = "";
  if (mode === "previous") {
    const laps = engine.session.laps;
    cmp = laps[laps.indexOf(lap) - 1] || null;
    label = "PREV";
  } else if (mode === "so-far") {
    cmp = valid.filter((l) => l.end <= lap.start).sort(byTime)[0] || null;
    label = "BEST";
  } else {
    cmp = valid.sort(byTime)[0] || null;
    label = engine.bestLap() === lap ? "2ND BEST" : "SESSION";
  }
  return cmp ? { cmp, label } : null;
}

/**
 * Where the comparison run would be now, as a time on `lap` itself: the
 * moment `lap` had covered the same fraction of its distance as `cmp` had at
 * this same time into its run. Puts a ghost on the current run's own line,
 * consistent with the delta. NaN when there's no profile.
 */
export function ghostTime(engine, cmp, lap, t) {
  const own = engine.profile(lap), cp = engine.profile(cmp);
  if (!own || !cp || !(own.total > 0) || !(cp.total > 0)) return NaN;
  const f = distanceAtTime(cp, t - lap.start) / cp.total;
  return lap.start + timeAtDistance(own, f * own.total);
}

/** True when the run's time counts (re-exported for widgets). */
export { counts };
