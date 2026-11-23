// Comparison graph by distance: a channel (speed by default) for this run and
// for a comparison run, plotted along the course instead of over time, with a
// cursor where you are and, underneath, the time gained or lost so far. The
// usual analysis view: where the lines part is where the time went.
//
// Both runs are lined up by fraction of their own distance, as the delta is,
// so a slightly longer line doesn't shift one run against the other.

import { widgets } from "../core/registry.js";
import { realComparison } from "../core/runs.js";
import { color } from "../core/theme.js";
import { timeAtDistance } from "../core/timing.js";
import { convert, formatDelta, formatNumber } from "../core/units.js";
import { CAP, drawPanel, drawText, measureText } from "../render/draw.js";
import { P } from "./common.js";

const SAMPLES = 500;

widgets.register({
  id: "distgraph",
  label: "Comparison graph (by distance)",
  description: "A channel, speed by default, for this run and a comparison run along the course, with a cursor where you are and a strip of time gained or lost underneath. Compares with real runs (the session best, best so far, or the previous run).",
  defaults: {
    w: 1500,
    h: 440,
    props: {
      channel: "@speed", unit: "mph", smoothing: 0, autoRange: true, min: 0, max: 80,
      compare: "session", window: 0, showAhead: false, showDelta: true,
      lineColor: "accent", compareColor: "text", gainColor: "good", lossColor: "bad", lineWidth: 5,
      showLegend: true, runLabel: "RUN {n}", decimals: 0, panel: true,
    },
  },
  props: [
    P.channel(),
    P.unit(),
    P.smoothing(),
    { key: "autoRange", label: "Fit the range to the two runs", type: "bool" },
    { key: "min", label: "Bottom (when not fitted)", type: "number", step: 1 },
    { key: "max", label: "Top (when not fitted)", type: "number", step: 1 },
    { key: "compare", label: "Compare with", type: "select", options: [
      { value: "session", label: "Session best (the next best when watching it)" },
      { value: "so-far", label: "Best before this run" },
      { value: "previous", label: "The previous run" }] },
    { key: "window", label: "Distance shown (m, 0 = the whole run)", type: "number", min: 0, step: 10 },
    { key: "showAhead", label: "Show the rest of this run faintly", type: "bool" },
    { key: "showDelta", label: "Time gained/lost strip", type: "bool" },
    P.color("lineColor", "This run's color"),
    P.color("compareColor", "Comparison run's color"),
    P.color("gainColor", "Gaining color"),
    P.color("lossColor", "Losing color"),
    { key: "lineWidth", label: "Line width", type: "number", min: 1, max: 40, step: 1 },
    { key: "showLegend", label: "Labels with values", type: "bool" },
    { key: "runLabel", label: "Run label ({n} = number)", type: "text" },
    P.decimals,
    P.panel,
  ],
  draw(ctx, { w, h, props, theme, frame, cache }) {
    const box = props.panel ? drawPanel(ctx, w, h, theme) : { x: 0, y: 0, w, h };
    const engine = frame.engine, tc = frame.timing;
    const lap = tc && tc.lap;
    if (!engine || !lap) return;
    const pick = realComparison(engine, props.compare, lap);
    const g = curves(cache, frame, lap, pick && pick.cmp, props);
    if (!g) return;

    const fNow = tc.state === "after" ? 1 : tc.state === "in" ? Math.max(0, Math.min(1, tc.distance / g.total)) : 0;
    // The x range: the whole run, or a window around where you are (more behind than ahead).
    let f0 = 0, f1 = 1;
    if (props.window > 0 && g.total > props.window) {
      const span = props.window / g.total;
      f0 = Math.max(0, Math.min(1 - span, fNow - span * 0.7));
      f1 = f0 + span;
    }
    const legendH = props.showLegend ? Math.min(box.h * 0.14, 56) : 0;
    const deltaH = props.showDelta && g.delta ? box.h * 0.26 : 0;
    const lw = props.lineWidth;
    const plot = { x: box.x, y: box.y + legendH + lw, w: box.w, h: box.h - legendH - deltaH - lw * 2 - (deltaH ? box.h * 0.04 : 0) };
    const xOf = (f) => plot.x + ((f - f0) / (f1 - f0)) * plot.w;
    const i0 = Math.max(0, Math.floor(f0 * SAMPLES)), i1 = Math.min(SAMPLES, Math.ceil(f1 * SAMPLES)), iNow = Math.round(fNow * SAMPLES);

    let lo = props.min, hi = props.max;
    if (props.autoRange) {
      lo = Infinity; hi = -Infinity;
      for (const arr of [g.own, g.cmp]) if (arr) for (let i = i0; i <= i1; i++) if (Number.isFinite(arr[i])) { lo = Math.min(lo, arr[i]); hi = Math.max(hi, arr[i]); }
      if (!(hi > lo)) { lo = props.min; hi = props.max; }
      const pad = (hi - lo) * 0.08;
      lo -= pad; hi += pad;
    }
    const yOf = (v) => plot.y + plot.h - Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1))) * plot.h;

    // Grid: quarter lines.
    ctx.strokeStyle = color(theme, "grid");
    ctx.lineWidth = Math.max(1, lw * 0.2);
    ctx.beginPath();
    for (const q of [0, 0.5, 1]) { ctx.moveTo(plot.x, plot.y + plot.h * q); ctx.lineTo(plot.x + plot.w, plot.y + plot.h * q); }
    ctx.stroke();

    const line = (arr, from, to, col, width, alpha) => {
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.strokeStyle = color(theme, col);
      ctx.lineWidth = width;
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.beginPath();
      let pen = false;
      for (let i = from; i <= to; i++) {
        const v = arr[i];
        if (!Number.isFinite(v)) { pen = false; continue; }
        const x = xOf(i / SAMPLES), y = yOf(v);
        if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
      }
      ctx.stroke();
      ctx.restore();
    };
    if (g.cmp) line(g.cmp, i0, i1, props.compareColor, lw * 0.7, 0.6);
    if (props.showAhead && iNow < i1) line(g.own, Math.max(i0, iNow), i1, props.lineColor, lw * 0.7, 0.3);
    if (iNow > i0) line(g.own, i0, Math.min(i1, iNow), props.lineColor, lw, 1);

    // Cursor and dots where you are.
    const cx = xOf(fNow);
    if (tc.state === "in") {
      ctx.fillStyle = color(theme, "text");
      ctx.fillRect(cx - Math.max(1, lw * 0.15), plot.y, Math.max(2, lw * 0.3), plot.h + deltaH + box.h * 0.04);
      for (const [arr, col] of [[g.cmp, props.compareColor], [g.own, props.lineColor]]) {
        const v = arr ? arr[iNow] : NaN;
        if (!Number.isFinite(v)) continue;
        ctx.beginPath();
        ctx.arc(cx, yOf(v), lw * 1.2, 0, Math.PI * 2);
        ctx.fillStyle = color(theme, col);
        ctx.fill();
      }
    }

    // Time gained (below the line) or lost (above) so far.
    if (deltaH) {
      const top = box.y + box.h - deltaH, mid = top + deltaH / 2;
      // The whole run: time gained or lost since the start. A window: since
      // the window's left edge, so the strip shows what this stretch cost.
      const base = f0 > 0 && Number.isFinite(g.delta[i0]) ? g.delta[i0] : 0;
      let range = 0.1;
      for (let i = i0; i <= i1; i++) if (Number.isFinite(g.delta[i])) range = Math.max(range, Math.abs(g.delta[i] - base));
      const dy = (d) => mid - Math.max(-1, Math.min(1, (d - base) / range)) * (deltaH / 2) * 0.9;
      ctx.strokeStyle = color(theme, "grid");
      ctx.lineWidth = Math.max(1, lw * 0.2);
      ctx.beginPath();
      ctx.moveTo(plot.x, mid); ctx.lineTo(plot.x + plot.w, mid);
      ctx.stroke();
      const upto = tc.state === "in" || tc.state === "after" ? Math.min(i1, iNow) : i0;
      if (upto > i0) {
        // One shape from the zero line, filled red above it (losing) and green below (gaining).
        const area = new Path2D();
        area.moveTo(xOf(i0 / SAMPLES), mid);
        for (let i = i0; i <= upto; i++) area.lineTo(xOf(i / SAMPLES), Number.isFinite(g.delta[i]) ? dy(g.delta[i]) : mid);
        area.lineTo(xOf(upto / SAMPLES), mid);
        area.closePath();
        for (const [y0, y1, col] of [[top, mid, props.lossColor], [mid, top + deltaH, props.gainColor]]) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(plot.x, y0, plot.w, y1 - y0);
          ctx.clip();
          ctx.fillStyle = color(theme, col);
          ctx.fill(area);
          ctx.restore();
        }
      }
      const now = g.delta[Math.min(SAMPLES, iNow)];
      if (tc.state !== "before" && Number.isFinite(now)) {
        const ds = deltaH * 0.42;
        drawText(ctx, theme, formatDelta(now, 2), plot.x + plot.w, top + ds * CAP + deltaH * 0.05, { role: "number", size: ds, color: now > 0 ? props.lossColor : props.gainColor, align: "right" });
      }
    }

    if (legendH) {
      const size = legendH * 0.7;
      const unit = props.unit ? ` ${props.unit}` : "";
      const val = (arr) => (arr && Number.isFinite(arr[iNow]) && tc.state !== "before" ? ` ${formatNumber(arr[iNow], props.decimals)}${unit}` : "");
      let x = box.x;
      const y = box.y + size * CAP + legendH * 0.1;
      const own = `${(props.runLabel || "").replace("{n}", lap.number)}${val(g.own)}`;
      drawText(ctx, theme, own, x, y, { role: "label", size, color: props.lineColor });
      x += measureText(ctx, theme, "label", size, own) + size * 1.2;
      if (g.cmp && pick) {
        const other = `vs ${(props.runLabel || "").replace("{n}", pick.cmp.number)} (${pick.label})${val(g.cmp)}`;
        drawText(ctx, theme, other, x, y, { role: "label", size, color: props.compareColor });
      } else {
        drawText(ctx, theme, "no run to compare with yet", x, y, { role: "label", size, color: "muted" });
      }
    }
  },
});

/**
 * The two runs sampled at SAMPLES+1 equal fractions of their distance, in the
 * display unit, and the time difference at each: { own, cmp, delta, total }.
 * Worked out once per run pair and channel setting.
 */
function curves(cache, frame, lap, cmp, props) {
  const engine = frame.engine;
  const key = [lap.number, cmp ? cmp.number : "-", props.channel, props.unit, props.smoothing].join("|");
  let c = cache.get("distgraph");
  if (c && c.engine === engine && c.key === key) return c.value;
  const ch = frame.channel(props.channel, props.smoothing);
  const dim = frame.dimension(props.channel);
  const own = engine.profile(lap), cp = cmp ? engine.profile(cmp) : null;
  let value = null;
  if (ch && own && own.total > 0) {
    const sample = (run, p) => {
      const out = new Float64Array(SAMPLES + 1);
      for (let i = 0; i <= SAMPLES; i++) out[i] = convert(ch.at(run.start + timeAtDistance(p, (i / SAMPLES) * p.total)), dim, props.unit);
      return out;
    };
    let delta = null;
    if (cp && cp.total > 0) {
      delta = new Float64Array(SAMPLES + 1);
      for (let i = 0; i <= SAMPLES; i++) {
        const f = i / SAMPLES;
        delta[i] = timeAtDistance(own, f * own.total) - timeAtDistance(cp, f * cp.total);
      }
    }
    value = { own: sample(lap, own), cmp: cp && cp.total > 0 ? sample(cmp, cp) : null, delta, total: own.total };
  }
  cache.set("distgraph", { engine, key, value });
  return value;
}
