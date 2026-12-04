// Shared bits for widget definitions: common prop descriptors and value formatting.

import { rawTime, resultMark } from "../core/results.js";
import { convert, formatDelta, formatLapTime, formatNumber } from "../core/units.js";
import { CAP, drawPanel, drawText, measureText } from "../render/draw.js";

/** Prop descriptor types the inspector knows how to edit:
 *  number, text, textarea, bool, color, select, channel, unit, font, shape, image */
export const P = {
  panel: { key: "panel", label: "Background panel", type: "bool" },
  channel: (label = "Channel") => ({ key: "channel", label, type: "channel" }),
  unit: (of = "channel") => ({ key: "unit", label: "Display unit", type: "unit", of }),
  decimals: { key: "decimals", label: "Decimals", type: "number", min: 0, max: 4, step: 1 },
  label: { key: "label", label: "Label", type: "text" },
  color: (key = "color", label = "Color") => ({ key, label, type: "color" }),
  align: { key: "align", label: "Align", type: "select", options: ["left", "center", "right"] },
  smoothing: (key = "smoothing", label = "Smoothing (seconds, 0 = off)") => ({
    key, label, type: "number", min: 0, max: 5, step: 0.05,
    hint: "Averages the channel over this long, centered on each moment, so it calms a jittery sensor without delaying it. About 0.3 suits the car's accelerometer (CAN lateral and longitudinal G).",
  }),
};

/** Formats a channel value for display according to its dimension. */
export function formatValue(frame, ref, { unit, decimals = 0, timeFormat = "auto", smoothing = 0 } = {}) {
  const v = frame.value(ref, smoothing);
  const dim = frame.dimension(ref);
  if (ref === "timing.delta") return formatDelta(v, decimals);
  if (dim === "time") return formatLapTime(v, decimals, timeFormat);
  return formatNumber(convert(v, dim, unit), decimals);
}

/** Value of a channel in its display unit (NaN when unavailable). */
export function displayValue(frame, ref, unit, smoothing = 0) {
  return convert(frame.value(ref, smoothing), frame.dimension(ref), unit);
}

/** A string as wide as the widest value of `digits` integer digits, for stable text sizing. */
export function sampleNumber(digits = 3, decimals = 0) {
  return "0".repeat(Math.max(1, digits)) + (decimals > 0 ? "." + "0".repeat(decimals) : "");
}

/** Replaces {tokens} in a text template. */
export function fillTokens(str, frame) {
  const tc = frame.timing;
  const s = frame.session;
  const map = {
    lap: () => (tc && Number.isFinite(tc.lapNumber) ? String(tc.lapNumber) : "-"),
    laps: () => (tc ? String(tc.fragmentLapCount || tc.lapCount || 0) : "-"),
    lapInFragment: () => (tc && Number.isFinite(tc.lapInFragment) ? String(tc.lapInFragment) : "-"),
    totalLaps: () => (tc ? String(tc.lapCount) : "-"),
    title: () => (s && s.meta.title) || "",
    track: () => (s && s.meta.track) || "",
    driver: () => (s && s.meta.driver) || "",
    vehicle: () => (s && s.meta.vehicle) || "",
    date: () => (s && s.meta.date) || new Date(frame.t * 1000).toLocaleDateString(),
    // The day of this moment of footage ({date} prefers the file's own date text).
    day: () => new Date(frame.t * 1000).toLocaleDateString(),
    time: () => new Date(frame.t * 1000).toLocaleTimeString(),
    state: () => (tc ? tc.state : ""),
    // Which equal part of the lap the car is in (the template's timing sections).
    section: () => (tc && Number.isFinite(tc.section) ? String(tc.section) : "-"),
    sections: () => (tc && tc.sections ? String(tc.sections) : "-"),
    // Raw time (official if entered) with the results mark: "1:08.849 +2".
    lastLap: () => (tc && tc.last ? String(tc.last.number) : "-"),
    bestLap: () => (tc && tc.best ? String(tc.best.number) : "-"),
    best: () => (tc && tc.best ? `${formatLapTime(rawTime(tc.best))} ${resultMark(tc.best)}`.trim() : "--"),
    last: () => (tc && tc.last ? `${formatLapTime(rawTime(tc.last))} ${resultMark(tc.last)}`.trim() : "--"),
  };
  // {lap} style, or {value:<channel>:<unit>:<decimals>}
  return str.replace(/\{([^{}]+)\}/g, (m, key) => {
    if (key.startsWith("value:")) {
      const [, ref, unit, dec] = key.split(":");
      return formatValue(frame, ref, { unit, decimals: Number(dec) || 0 });
    }
    return map[key] ? map[key]() : m;
  });
}

/** Inspector props for a card's tag segment (see drawTag). */
export const tagProps = [
  { key: "tag", label: "Tag (tokens allowed, e.g. {lap}; empty = none)", type: "text" },
  { key: "tagLabel", label: "Tag small text (e.g. LAP)", type: "text" },
  { key: "tagWidth", label: "Tag width (% of the element)", type: "number", min: 5, max: 80, step: 1 },
  P.color("tagColor", "Tag color"),
  P.color("tagTextColor", "Tag text color"),
];

export const TAG_DEFAULTS = { tag: "", tagLabel: "", tagWidth: 22, tagColor: "accent", tagTextColor: "text" };

/**
 * A colored tag segment at the left of a card ("3 LAP"), in the theme's
 * panel shape, with a big token-filled text and an optional small word after
 * it. Returns how much width it took (0 without a tag): the caller moves its
 * own panel right by that much.
 */
export function drawTag(ctx, theme, w, h, props, frame) {
  if (!props.tag) return 0;
  const tw = Math.max(1, Math.min(w * 0.9, (w * (props.tagWidth ?? 22)) / 100));
  const gap = Math.max(2, h * 0.12);
  const box = drawPanel(ctx, tw, h, theme, { fill: props.tagColor || "accent", stroke: "none" });
  const big = fillTokens(props.tag, frame);
  const small = props.tagLabel || "";
  const bigMax = (box.h / CAP) * 0.9;
  const smallOf = (s) => s * 0.42;
  // Fit "big small" into the inner box at one shared baseline.
  const widthAt = (s) => measureText(ctx, theme, "number", s, big) + (small ? s * 0.2 + measureText(ctx, theme, "label", smallOf(s), small) : 0);
  let size = bigMax;
  const wAt = widthAt(size);
  if (wAt > box.w) size *= box.w / wAt;
  const total = widthAt(size);
  const x0 = box.x + (box.w - total) / 2;
  const base = box.y + (box.h + size * CAP) / 2;
  const col = props.tagTextColor || "text";
  drawText(ctx, theme, big, x0, base, { role: "number", size, color: col });
  if (small) drawText(ctx, theme, small, x0 + measureText(ctx, theme, "number", size, big) + size * 0.2, base, { role: "label", size: smallOf(size), color: col });
  return tw + gap;
}
