// What a widget sees when drawing one video frame: the time, channel values
// at that time, and lap timing. Timing values are exposed as virtual channels
// ("timing.delta" etc.) so any widget that shows a channel can show them too.

import { rawTime } from "./results.js";

export const VIRTUAL_CHANNELS = {
  "timing.elapsed": { label: "Lap time (running)", dimension: "time" },
  "timing.delta": { label: "Delta to comparison lap", dimension: "time" },
  "timing.predicted": { label: "Predicted lap time", dimension: "time" },
  "timing.last": { label: "Last lap time", dimension: "time" },
  "timing.best": { label: "Best lap time so far", dimension: "time" },
  "timing.target": { label: "Comparison lap time (best, theoretical or chosen lap)", dimension: "time" },
  "timing.lap": { label: "Lap number", dimension: "none" },
  "timing.progress": { label: "Lap progress", dimension: "percent" },
  "timing.distance": { label: "Distance into lap", dimension: "distance" },
  "timing.remaining": { label: "Distance to finish", dimension: "distance" },
};

export const DELTA_LABELS = { session: "SESSION", "so-far": "BEST", theoretical: "THEO" };

export function makeFrame(session, timing, t, cache) {
  const tc = timing ? timing.context(t) : null;
  return {
    t,
    session,
    timing: tc,
    engine: timing, // the Timing object, for widgets that need deltas at other times
    cache,
    /** A channel's value now; `smoothing` (seconds) averages it, see channel(). */
    value(ref, smoothing = 0) {
      if (!ref) return NaN;
      if (ref.startsWith("timing.")) return timingValue(tc, ref);
      const ch = this.channel(ref, smoothing);
      if (!ch) return NaN;
      return ch.role === "gear" ? ch.stepAt(t) : ch.at(t);
    },
    /** The channel for a reference, averaged over `smoothing` seconds when
     *  that's above 0 (Channel.smoothed). Gears are never averaged. */
    channel(ref, smoothing = 0) {
      const ch = ref && session ? session.channel(ref) : undefined;
      return ch && smoothing > 0 && ch.role !== "gear" ? ch.smoothed(smoothing) : ch;
    },
    /** Delta against a comparison mode ("session", "so-far", "theoretical",
     *  "template"): { delta, self, label }. See Timing.comparisonFor(). */
    deltaFor(mode) {
      if (!tc || !timing) return { delta: NaN, self: false, label: "" };
      if (!mode || mode === "template") return { delta: tc.delta, self: tc.deltaSelf, label: tc.comparisonLabel };
      const cmp = timing.comparisonFor(mode, tc.lap);
      const r = timing.deltaAgainst(cmp, tc.lap, tc.state, t);
      return { ...r, label: DELTA_LABELS[mode] || "" };
    },
    dimension(ref) {
      if (!ref) return "none";
      if (VIRTUAL_CHANNELS[ref]) return VIRTUAL_CHANNELS[ref].dimension;
      const ch = session && session.channel(ref);
      return ch ? ch.dimension || "none" : "none";
    },
  };
}

function timingValue(tc, ref) {
  if (!tc) return NaN;
  switch (ref) {
    case "timing.elapsed": return tc.elapsed;
    case "timing.delta": return tc.delta;
    case "timing.predicted": return tc.predicted;
    case "timing.last": return tc.last ? rawTime(tc.last) : NaN;
    case "timing.best": return tc.best ? rawTime(tc.best) : NaN;
    case "timing.target": return tc.comparison ? tc.comparison.duration : NaN;
    case "timing.lap": return tc.lapNumber;
    case "timing.progress": return tc.progress * 100;
    case "timing.distance": return tc.distance;
    case "timing.remaining": return tc.remaining;
    default: return NaN;
  }
}
