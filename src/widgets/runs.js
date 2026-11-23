// Run-by-run timing elements: sector (split) times and the list of runs.

import { widgets } from "../core/registry.js";
import { color } from "../core/theme.js";
import { rawTime, resultMark } from "../core/results.js";
import { sectorEnds, sectorStatus, sectorTable } from "../core/runs.js";
import { formatDelta, formatLapTime } from "../core/units.js";
import { CAP, drawPanel, drawText, fitSize, measureText } from "../render/draw.js";
import { P } from "./common.js";

/** Sector table for the session's current laps and results, worked out once per change. */
function cachedTable(cache, engine, n) {
  const sig = [n, engine.conePenalty, ...engine.session.laps.map((l) => `${l.number}${l.excluded ? "x" : ""}${l.result ? JSON.stringify(l.result) : ""}`)].join("|");
  let c = cache.get("sectors");
  if (!c || c.engine !== engine || c.sig !== sig) {
    c = { engine, sig, table: sectorTable(engine, n) };
    cache.set("sectors", c);
  }
  return c.table;
}

const STATUS_COLOR = { best: "bestColor", improved: "improvedColor", slower: "slowerColor", invalid: "muted" };

widgets.register({
  id: "sectors",
  label: "Sector times",
  description: "The run split into equal-distance sectors, each showing its time once you've driven it, colored the timing-screen way: purple fastest of the session, green faster than every earlier run, yellow slower. Off-course and skipped runs stay grey.",
  defaults: {
    w: 1200,
    h: 220,
    props: {
      count: 3, label: "S{n}", decimals: 2, showDelta: true, showRunning: true,
      bestColor: "#B455FF", improvedColor: "good", slowerColor: "#FFD400", panel: true,
    },
  },
  props: [
    { key: "count", label: "Sectors", type: "number", min: 2, max: 12, step: 1 },
    { key: "label", label: "Sector label ({n} = number)", type: "text" },
    P.decimals,
    { key: "showDelta", label: "Show the gap to the session's fastest sector", type: "bool" },
    { key: "showRunning", label: "Show the time ticking in the current sector", type: "bool" },
    P.color("bestColor", "Fastest of the session (purple)"),
    P.color("improvedColor", "Faster than earlier runs (green)"),
    P.color("slowerColor", "Slower than an earlier run (yellow)"),
    P.panel,
  ],
  draw(ctx, { w, h, props, theme, frame, cache }) {
    const box = props.panel ? drawPanel(ctx, w, h, theme) : { x: 0, y: 0, w, h };
    const n = Math.max(2, Math.min(12, Math.round(props.count)));
    const engine = frame.engine, tc = frame.timing;
    const lap = tc && tc.lap;
    const table = engine ? cachedTable(cache, engine, n) : null;
    const times = table && lap ? table.byLap.get(lap) : null;
    const ends = engine && lap ? sectorEnds(engine, lap, n) : null;
    const into = !tc ? NaN : tc.state === "in" ? frame.t - lap.start : tc.state === "after" ? Infinity : 0;

    const gap = box.w * 0.012;
    const colW = (box.w - gap * (n - 1)) / n;
    const barH = Math.max(3, box.h * 0.07);
    // Rows top to bottom: label, time, gap to the best, status bar.
    const labelSize = Math.min(box.h * 0.17, colW * 0.16);
    const labelH = labelSize * 1.35;
    const barArea = barH * 2;
    const deltaH = props.showDelta ? (box.h - labelH - barArea) * 0.3 : 0;
    const timeH = box.h - labelH - barArea - deltaH;
    const timeSize = fitSize(ctx, theme, "number", "00." + "0".repeat(props.decimals), colW * 0.92, (timeH / CAP) * 0.78);
    for (let k = 0; k < n; k++) {
      const x = box.x + k * (colW + gap);
      const done = times && ends && into >= ends[k] - 1e-9;
      const running = !done && times && ends && tc.state === "in" && (k === 0 || into >= ends[k - 1]);
      const status = done ? sectorStatus(table, lap, k) : null;
      const col = status ? (STATUS_COLOR[status] === "muted" ? "muted" : props[STATUS_COLOR[status]]) : "grid";

      drawText(ctx, theme, (props.label || "").replace("{n}", k + 1), x, box.y + labelSize * CAP + labelSize * 0.1, { role: "label", size: labelSize, color: "muted" });
      let text = "--", textColor = "muted";
      if (done) { text = formatLapTime(times[k], props.decimals); textColor = "text"; }
      else if (running && props.showRunning) { text = formatLapTime(into - (k ? ends[k - 1] : 0), props.decimals); textColor = "muted"; }
      const ty = box.y + labelH + (timeH + timeSize * CAP) / 2;
      drawText(ctx, theme, text, x + colW / 2, ty, { role: "number", size: timeSize, color: textColor, align: "center" });
      if (deltaH && done && status !== "invalid") {
        const d = times[k] - table.best[k];
        const ds = Math.min((deltaH * 0.75) / CAP, timeSize * 0.45);
        const dy = box.y + labelH + timeH + (deltaH + ds * CAP) / 2;
        drawText(ctx, theme, Math.abs(d) < 0.5 * 10 ** -props.decimals ? "BEST" : formatDelta(d, props.decimals), x + colW / 2, dy, { role: "number", size: ds, color: col, align: "center" });
      }
      // The status bar along the bottom.
      ctx.fillStyle = color(theme, col);
      ctx.beginPath();
      ctx.roundRect(x, box.y + box.h - barH, colW, barH, barH / 2);
      ctx.fill();
      if (running) {
        const f = Math.max(0, Math.min(1, (into - (k ? ends[k - 1] : 0)) / (ends[k] - (k ? ends[k - 1] : 0))));
        ctx.fillStyle = color(theme, "text");
        ctx.globalAlpha *= 0.5;
        ctx.beginPath();
        ctx.roundRect(x, box.y + box.h - barH, Math.max(barH, colW * f), barH, barH / 2);
        ctx.fill();
        ctx.globalAlpha /= 0.5;
      }
    }
  },
});

widgets.register({
  id: "laplist",
  label: "Run / lap list",
  description: "Every run in a column: its time with cones or OC/DNF beside it, the gap to the best, the best highlighted and the current run marked. Can show only runs driven so far (as it was at the time) or all of them.",
  defaults: {
    w: 700,
    h: 480,
    props: {
      title: "RUNS", rowLabel: "RUN {n}", show: "so-far", maxRows: 6, timeShown: "raw", decimals: 3, showDelta: true,
      bestColor: "#B455FF", currentColor: "accent", markColor: "bad", panel: true,
    },
  },
  props: [
    { key: "title", label: "Title (empty = none)", type: "text" },
    { key: "rowLabel", label: "Row label ({n} = run number)", type: "text" },
    { key: "show", label: "Runs shown", type: "select", options: [
      { value: "so-far", label: "Driven so far (as it was at the time)" },
      { value: "all", label: "All runs of the session" }] },
    { key: "maxRows", label: "Rows at most (the latest stay)", type: "number", min: 1, max: 30, step: 1 },
    { key: "timeShown", label: "Time", type: "select", options: [
      { value: "raw", label: "Raw time, with cones beside it" },
      { value: "counted", label: "Time with cone penalties added" }] },
    P.decimals,
    { key: "showDelta", label: "Show the gap to the best", type: "bool" },
    P.color("bestColor", "Best run color"),
    P.color("currentColor", "Current run marker"),
    P.color("markColor", "Cones / OC / DNF color"),
    P.panel,
  ],
  draw(ctx, { w, h, props, theme, frame }) {
    const box = props.panel ? drawPanel(ctx, w, h, theme) : { x: 0, y: 0, w, h };
    const engine = frame.engine, tc = frame.timing, s = frame.session;
    if (!engine || !s) return;
    const t = frame.t;
    const soFar = props.show !== "all";
    let laps = s.laps.filter((l) => !soFar || l.start <= t);
    const current = tc && tc.state !== "none" ? tc.lap : null;
    const max = Math.max(1, Math.round(props.maxRows));
    if (laps.length > max) {
      // Keep the current run in view, with the ones before it.
      const ci = current ? laps.indexOf(current) : -1;
      const end = ci >= 0 ? Math.max(max, ci + 1) : laps.length;
      laps = laps.slice(end - max, end);
    }
    const best = soFar ? engine.bestLap(t) : engine.bestLap();
    const bestT = best ? engine.countedTime(best) : NaN;

    const titleH = props.title ? box.h * 0.14 : 0;
    if (props.title) drawText(ctx, theme, props.title, box.x, box.y + titleH * 0.75, { role: "label", size: titleH * 0.75, color: "muted" });
    const rowH = (box.h - titleH) / max;
    const size = Math.min(rowH * 0.62, box.w * 0.075);
    const markW = measureText(ctx, theme, "number", size * 0.7, "DNF ");
    const deltaW = props.showDelta ? measureText(ctx, theme, "number", size * 0.8, "+00.00 ") : 0;
    laps.forEach((lap, i) => {
      const y = box.y + titleH + i * rowH;
      const base = y + (rowH + size * CAP) / 2;
      const isCurrent = lap === current;
      const running = isCurrent && tc.state === "in";
      if (isCurrent) {
        ctx.fillStyle = color(theme, props.currentColor);
        ctx.beginPath();
        ctx.roundRect(box.x, y + rowH * 0.15, Math.max(4, size * 0.18), rowH * 0.7, 2);
        ctx.fill();
      }
      const muted = lap.excluded;
      drawText(ctx, theme, (props.rowLabel || "").replace("{n}", lap.number), box.x + size * 0.45, base, { role: "label", size: size * 0.8, color: muted ? "muted" : "text" });
      const right = box.x + box.w - deltaW;
      if (running) {
        drawText(ctx, theme, formatLapTime(t - lap.start, props.decimals), right - markW, base, { role: "number", size, color: "muted", align: "right" });
        return;
      }
      const shownTime = props.timeShown === "counted" ? engine.countedTime(lap) : rawTime(lap);
      const mark = resultMark(lap);
      const isBest = lap === best;
      const timeColor = muted ? "muted" : isBest ? props.bestColor : "text";
      const shownText = props.timeShown === "counted" && !Number.isFinite(shownTime) ? "" : formatLapTime(shownTime, props.decimals);
      drawText(ctx, theme, shownText, right - markW, base, { role: "number", size, color: timeColor, align: "right" });
      if (mark && !(props.timeShown === "counted" && /^\+/.test(mark))) drawText(ctx, theme, mark, right - markW + size * 0.2, base, { role: "number", size: size * 0.7, color: props.markColor });
      if (deltaW) {
        const ct = engine.countedTime(lap);
        const text = isBest ? "BEST" : Number.isFinite(ct) && Number.isFinite(bestT) ? formatDelta(ct - bestT, 2) : "";
        if (text) drawText(ctx, theme, text, box.x + box.w, base, { role: "number", size: size * 0.8, color: isBest ? props.bestColor : "muted", align: "right" });
      }
    });
  },
});
