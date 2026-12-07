// Gauges: linear bar (throttle, brake, progress), arc dial (speed, RPM),
// and the G-force circle.

import { widgets } from "../core/registry.js";
import { color } from "../core/theme.js";
import { formatNumber } from "../core/units.js";
import { CAP, drawPanel, drawText, fitSize, shapePath } from "../render/draw.js";
import { P, displayValue, formatValue, sampleNumber } from "./common.js";

widgets.register({
  id: "bar",
  label: "Bar gauge",
  description: "A channel as a filling bar: throttle, brake, RPM, lap progress. Optionally segmented.",
  defaults: {
    w: 160,
    h: 600,
    props: { channel: "@throttle", unit: "%", min: 0, max: 100, orientation: "vertical", label: "THR", fill: "good", segments: 0, showValue: false, decimals: 0, panel: false, barShape: "rounded", smoothing: 0, labelInside: false, labelColor: "muted", trackTint: false },
  },
  props: [
    P.channel(),
    P.unit(),
    P.smoothing(),
    { key: "min", label: "Min", type: "number", step: 1 },
    { key: "max", label: "Max", type: "number", step: 1 },
    { key: "orientation", label: "Orientation", type: "select", options: ["vertical", "horizontal"] },
    P.label,
    { key: "labelInside", label: "Label inside the bar (horizontal)", type: "bool" },
    P.color("labelColor", "Label color"),
    P.color("fill", "Fill"),
    { key: "trackTint", label: "Empty part: dim fill color (instead of gray)", type: "bool" },
    { key: "barShape", label: "Bar shape", type: "shape" },
    { key: "segments", label: "Segments (0 = solid)", type: "number", min: 0, max: 100, step: 1 },
    { key: "showValue", label: "Show value", type: "bool" },
    P.decimals,
    P.panel,
  ],
  draw(ctx, { w, h, props, theme, frame }) {
    const box = props.panel ? drawPanel(ctx, w, h, theme) : { x: 0, y: 0, w, h };
    const vertical = props.orientation !== "horizontal";
    const v = displayValue(frame, props.channel, props.unit, props.smoothing);
    const frac = Number.isFinite(v) ? Math.max(0, Math.min(1, (v - props.min) / (props.max - props.min || 1))) : 0;
    // Inside: label (and value) drawn over a full-size horizontal bar.
    const inside = props.labelInside && !vertical;
    const labelSize = inside ? box.h * 0.6 : props.label || props.showValue ? (vertical ? Math.min(box.w * 0.45, box.h * 0.1) : box.h * 0.45) : 0;
    const track = props.trackTint ? props.fill : "grid";
    const paintTrack = () => {
      ctx.save();
      if (props.trackTint) ctx.globalAlpha *= 0.32;
      ctx.fillStyle = color(theme, track);
      ctx.fill();
      ctx.restore();
    };

    let bar;
    if (inside) bar = { ...box };
    else if (vertical) bar = { x: box.x, y: box.y, w: box.w, h: box.h - (labelSize ? labelSize * 1.4 : 0) };
    else bar = { x: box.x + (props.label ? box.w * 0.22 : 0), y: box.y, w: box.w - (props.label ? box.w * 0.22 : 0) - (props.showValue ? box.w * 0.18 : 0), h: box.h };

    const r = Math.min(bar.w, bar.h) / 2;
    const segs = Math.max(0, Math.round(props.segments));
    if (segs > 0) {
      const gap = (vertical ? bar.h : bar.w) * 0.12 / segs;
      const len = ((vertical ? bar.h : bar.w) - gap * (segs - 1)) / segs;
      for (let i = 0; i < segs; i++) {
        const on = (i + 0.5) / segs <= frac;
        const p = i * (len + gap);
        const sx = vertical ? bar.x : bar.x + p, sy = vertical ? bar.y + bar.h - p - len : bar.y;
        shapePath(ctx, props.barShape, sx, sy, vertical ? bar.w : len, vertical ? len : bar.h, { radius: Math.min(r, len / 2) });
        if (on) {
          ctx.fillStyle = color(theme, props.fill);
          ctx.fill();
        } else paintTrack();
      }
    } else {
      shapePath(ctx, props.barShape, bar.x, bar.y, bar.w, bar.h, { radius: r });
      paintTrack();
      if (frac > 0) {
        ctx.save();
        shapePath(ctx, props.barShape, bar.x, bar.y, bar.w, bar.h, { radius: r });
        ctx.clip();
        ctx.fillStyle = color(theme, props.fill);
        if (vertical) ctx.fillRect(bar.x, bar.y + bar.h * (1 - frac), bar.w, bar.h * frac);
        else ctx.fillRect(bar.x, bar.y, bar.w * frac, bar.h);
        ctx.restore();
      }
    }

    if (inside) {
      const base = bar.y + (bar.h + labelSize * CAP) / 2;
      const pad = bar.h * 0.35;
      if (props.label) drawText(ctx, theme, props.label, bar.x + pad, base, { role: "label", size: labelSize, color: props.labelColor });
      if (props.showValue && Number.isFinite(v)) drawText(ctx, theme, formatNumber(v, props.decimals), bar.x + bar.w - pad, base, { role: "number", size: labelSize, color: props.labelColor, align: "right" });
    } else if (vertical) {
      const showV = props.showValue && Number.isFinite(v);
      const text = showV ? formatNumber(v, props.decimals) : props.label;
      if (text) drawText(ctx, theme, text, box.x + box.w / 2, box.y + box.h, { role: showV ? "number" : "label", size: labelSize, color: props.labelColor, align: "center" });
    } else {
      if (props.label) drawText(ctx, theme, props.label, box.x, box.y + (box.h + labelSize * CAP) / 2, { role: "label", size: labelSize, color: props.labelColor });
      if (props.showValue && Number.isFinite(v)) drawText(ctx, theme, formatNumber(v, props.decimals), box.x + box.w, box.y + (box.h + labelSize * CAP) / 2, { role: "number", size: labelSize, color: "text", align: "right" });
    }
  },
});

widgets.register({
  id: "dial",
  label: "Dial gauge",
  description: "A channel on an arc with ticks and a big value: speed, RPM, throttle. Optional redline, needle and outline ring; the value can sit in the center or at the bottom.",
  defaults: {
    w: 700,
    h: 700,
    props: {
      channel: "@speed", unit: "mph", min: 0, max: 120, majorStep: 20, minorPerMajor: 4, startAngle: 135, sweep: 270,
      decimals: 0, digits: 3, label: "MPH", fill: "accent", redline: 0, redlineColor: "bad", arcWidth: 34, tickLabels: true, panel: false, smoothing: 0,
      arc: "track", needle: false, needleColor: "bad", ring: false, ringColor: "text", valuePosition: "center", tickColor: "text", tickLabelColor: "muted", tickDivisor: 1, tickLabelSize: 11, labelSize: 13,
    },
  },
  props: [
    P.channel(),
    P.unit(),
    P.smoothing(),
    { key: "min", label: "Min", type: "number", step: 1 },
    { key: "max", label: "Max", type: "number", step: 1 },
    { key: "majorStep", label: "Major tick step", type: "number", min: 0, step: 1 },
    { key: "minorPerMajor", label: "Minor ticks per major", type: "number", min: 0, max: 20, step: 1 },
    { key: "shapePreset", label: "Shape", type: "preset", options: [
      { label: "¾ circle (speedometer)", values: { startAngle: 135, sweep: 270 } },
      { label: "Wide (240°, value at the bottom)", values: { startAngle: 150, sweep: 240 } },
      { label: "Half circle, top", values: { startAngle: 180, sweep: 180 } },
      { label: "Quarter arc, left (throttle, brake)", values: { startAngle: 135, sweep: 90 } },
      { label: "Full circle", values: { startAngle: 90, sweep: 360 } },
    ], custom: [
      { key: "startAngle", label: "Start angle (deg, 0 = right)", type: "number", step: 1 },
      { key: "sweep", label: "Sweep (deg)", type: "number", min: 10, max: 360, step: 1 },
    ] },
    { key: "arc", label: "Arc", type: "select", options: [
      { value: "track", label: "Filled arc on a dim track" },
      { value: "fill", label: "Filled arc only" },
      { value: "none", label: "No arc (ticks and needle)" },
    ] },
    { key: "arcWidth", label: "Arc width", type: "number", min: 1, step: 1 },
    { key: "redline", label: "Redline from (0 = off)", type: "number", step: 1 },
    P.color("fill", "Arc color"),
    P.color("redlineColor", "Redline color"),
    { key: "needle", label: "Needle", type: "bool" },
    P.color("needleColor", "Needle color"),
    { key: "ring", label: "Outline ring", type: "bool" },
    P.color("ringColor", "Ring color"),
    { key: "tickLabels", label: "Tick labels", type: "bool" },
    { key: "tickDivisor", label: "Tick labels divided by (1000 for RPM ×1000)", type: "number", min: 1, step: 1 },
    P.color("tickColor", "Tick color"),
    P.color("tickLabelColor", "Tick label color"),
    { key: "tickLabelSize", label: "Tick label size (% of radius)", type: "number", min: 4, max: 30, step: 1 },
    { key: "valuePosition", label: "Value position", type: "select", options: ["center", "bottom"] },
    { key: "labelSize", label: "Label size (% of radius)", type: "number", min: 4, max: 40, step: 1 },
    P.decimals,
    { key: "digits", label: "Size for digits", type: "number", min: 1, max: 6, step: 1 },
    P.label,
    P.panel,
  ],
  draw(ctx, { w, h, props, theme, frame }) {
    const box = props.panel ? drawPanel(ctx, w, h, theme) : { x: 0, y: 0, w, h };
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    const R = Math.min(box.w, box.h) / 2 - props.arcWidth / 2;
    const a0 = (props.startAngle * Math.PI) / 180;
    const sweep = (props.sweep * Math.PI) / 180;
    const span = props.max - props.min || 1;
    const ang = (val) => a0 + sweep * Math.max(0, Math.min(1, (val - props.min) / span));
    const v = displayValue(frame, props.channel, props.unit, props.smoothing);

    const arcMode = props.arc || "track";
    if (props.ring) {
      ctx.lineWidth = Math.max(2, R * 0.028);
      ctx.strokeStyle = color(theme, props.ringColor);
      ctx.beginPath();
      ctx.arc(cx, cy, R + props.arcWidth / 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineCap = "butt";
    ctx.lineWidth = props.arcWidth;
    if (arcMode === "track") {
      ctx.strokeStyle = color(theme, "grid");
      ctx.beginPath();
      ctx.arc(cx, cy, R, a0, a0 + sweep);
      ctx.stroke();
    }
    if (arcMode !== "none" && props.redline > props.min && props.redline < props.max) {
      ctx.strokeStyle = color(theme, props.redlineColor);
      ctx.globalAlpha *= 0.45;
      ctx.beginPath();
      ctx.arc(cx, cy, R, ang(props.redline), a0 + sweep);
      ctx.stroke();
      ctx.globalAlpha /= 0.45;
    }
    if (arcMode !== "none" && Number.isFinite(v) && v > props.min) {
      const over = props.redline > props.min && v >= props.redline;
      ctx.strokeStyle = color(theme, over ? props.redlineColor : props.fill);
      ctx.beginPath();
      ctx.arc(cx, cy, R, a0, ang(v));
      ctx.stroke();
    }

    if (props.majorStep > 0) {
      // With no arc the ticks start at the arc's outer edge.
      const tickIn = arcMode === "none" ? R + props.arcWidth / 2 - R * 0.02 : R - props.arcWidth / 2 - R * 0.02;
      const labelR = tickIn - R * 0.24;
      const ls = R * (props.tickLabelSize || 11) / 100;
      ctx.strokeStyle = color(theme, props.tickColor || "text");
      const minor = Math.max(0, Math.round(props.minorPerMajor));
      const step = minor ? props.majorStep / minor : props.majorStep;
      for (let k = 0, val = props.min; val <= props.max + 1e-9; k++, val = props.min + k * step) {
        const major = !minor || k % minor === 0;
        const a = ang(val);
        const len = major ? R * 0.09 : R * 0.045;
        ctx.lineWidth = major ? R * 0.018 : R * 0.009;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * tickIn, cy + Math.sin(a) * tickIn);
        ctx.lineTo(cx + Math.cos(a) * (tickIn - len), cy + Math.sin(a) * (tickIn - len));
        ctx.stroke();
        if (major && props.tickLabels) {
          drawText(ctx, theme, formatNumber(val / (props.tickDivisor || 1), 0), cx + Math.cos(a) * labelR, cy + Math.sin(a) * labelR + (ls * CAP) / 2, { role: "label", size: ls, color: props.tickLabelColor || "muted", align: "center" });
        }
      }
    }

    if (props.needle && Number.isFinite(v)) {
      const a = ang(v);
      const r2 = R + props.arcWidth / 2 - R * 0.02;
      const b = R * 0.03;
      const ux = Math.cos(a), uy = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(cx - uy * b, cy + ux * b);
      ctx.lineTo(cx + ux * r2, cy + uy * r2);
      ctx.lineTo(cx + uy * b, cy - ux * b);
      ctx.closePath();
      ctx.fillStyle = color(theme, props.needleColor);
      ctx.fill();
    }

    const bottom = props.valuePosition === "bottom";
    const vs = fitSize(ctx, theme, "number", sampleNumber(props.digits, props.decimals), R * (bottom ? 0.8 : 1.0), (R * (bottom ? 0.34 : 0.42)) / CAP);
    // Bottom: the value sits in the gap under the center, the label above the center.
    const vy = bottom ? cy + R * 0.92 : cy + (vs * CAP) / 2;
    drawText(ctx, theme, formatValue(frame, props.channel, props), cx, vy, { role: "number", size: vs, color: "text", align: "center" });
    if (props.label) drawText(ctx, theme, props.label, cx, bottom ? cy - R * 0.28 : cy + vs * CAP / 2 + R * 0.24, { role: "label", size: R * (props.labelSize || 13) / 100, color: "muted", align: "center" });
  },
});

widgets.register({
  id: "gcircle",
  needs: ["latChannel", "lonChannel"],
  label: "G-force circle",
  description: "Lateral vs. longitudinal G as a dot in rings, with a fading trail.",
  defaults: {
    w: 600,
    h: 600,
    props: {
      latChannel: "@lat_g", lonChannel: "@lon_g", max: 1.5, rings: 3, trail: 1.0, invertX: false, invertY: false, dot: "marker", showValue: true, panel: false, smoothing: 0,
      sideValues: false, latLabel: "LAT", lonLabel: "LON", sideDecimals: 1, sidePanel: true,
      face: "panel", ringColor: "grid", crossDash: false, crossOverhang: 0, ringLabels: "none", ringUnit: "G",
    },
  },
  props: [
    { key: "latChannel", label: "Lateral channel", type: "channel" },
    { key: "lonChannel", label: "Longitudinal channel", type: "channel" },
    P.smoothing(),
    { key: "max", label: "Outer ring (G)", type: "number", min: 0.1, max: 6, step: 0.1 },
    { key: "rings", label: "Rings", type: "number", min: 1, max: 10, step: 1 },
    { key: "trail", label: "Trail (seconds)", type: "number", min: 0, max: 10, step: 0.1 },
    { key: "invertX", label: "Flip left/right", type: "bool" },
    { key: "invertY", label: "Flip up/down", type: "bool" },
    P.color("dot", "Dot color"),
    { key: "showValue", label: "Show total G", type: "bool" },
    { key: "sideValues", label: "Lateral and longitudinal G beside the circle", type: "bool", hint: "Make the element wider than tall: the circle takes the left, the two numbers the rest." },
    { key: "latLabel", label: "Lateral label", type: "text" },
    { key: "lonLabel", label: "Longitudinal label", type: "text" },
    { key: "sideDecimals", label: "Side decimals", type: "number", min: 0, max: 3, step: 1 },
    { key: "sidePanel", label: "Panel behind the side numbers", type: "bool" },
    P.color("face", "Face (none = see-through)"),
    P.color("ringColor", "Rings and crosshair"),
    { key: "crossDash", label: "Dashed crosshair", type: "bool" },
    { key: "crossOverhang", label: "Crosshair past the outer ring (% of radius)", type: "number", min: 0, max: 40, step: 1 },
    { key: "ringLabels", label: "Ring labels", type: "select", options: [
      { value: "none", label: "None" },
      { value: "each", label: "Each ring (1G, 2G)" },
      { value: "outer", label: "Outer ring only, top right" },
    ] },
    { key: "ringUnit", label: "Ring label unit", type: "text" },
    P.panel,
  ],
  draw(ctx, { w, h, props, theme, frame }) {
    let box = props.panel ? drawPanel(ctx, w, h, theme) : { x: 0, y: 0, w, h };
    if (props.sideValues) {
      // Circle in a square on the left, numbers in the rest.
      const d = Math.min(box.h, box.w * 0.6);
      const gap = d * 0.06;
      const rest = { x: box.x + d + gap, y: box.y + (box.h - d) / 2, w: box.w - d - gap, h: d };
      if (rest.w > 1) drawSideValues(ctx, theme, rest, props, frame);
      box = { x: box.x, y: box.y, w: d, h: box.h };
    }
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    // The crosshair may run past the outer ring: shrink the rings to keep it inside the box.
    const over = Math.max(0, Number(props.crossOverhang) || 0) / 100;
    const R = Math.min(box.w, box.h) / 2 / (1 + over);
    const face = props.face ?? "panel";
    if (face && face !== "none") {
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = color(theme, face);
      ctx.fill();
    }
    ctx.strokeStyle = color(theme, props.ringColor || "grid");
    ctx.lineWidth = Math.max(1, R * 0.012);
    for (let i = 1; i <= props.rings; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, (R * i) / props.rings, 0, Math.PI * 2);
      ctx.stroke();
    }
    const Rc = R * (1 + over);
    if (props.crossDash) ctx.setLineDash([R * 0.05, R * 0.04]);
    ctx.beginPath();
    ctx.moveTo(cx - Rc, cy);
    ctx.lineTo(cx + Rc, cy);
    ctx.moveTo(cx, cy - Rc);
    ctx.lineTo(cx, cy + Rc);
    ctx.stroke();
    ctx.setLineDash([]);
    if (props.ringLabels === "each" || props.ringLabels === "outer") {
      const ls = R * 0.12;
      const fmt = (g) => `${formatNumber(g, Number.isInteger(g) ? 0 : 1)}${props.ringUnit || ""}`;
      if (props.ringLabels === "each") {
        for (let i = 1; i <= props.rings; i++) {
          const r = (R * i) / props.rings;
          drawText(ctx, theme, fmt((props.max * i) / props.rings), cx, cy - r - ls * 0.15, { role: "label", size: ls, color: "text", align: "center" });
        }
      } else {
        // Top right, outside the ring and right-aligned to the crosshair's end.
        drawText(ctx, theme, fmt(props.max), cx + Rc, cy - R * 0.8, { role: "number", size: ls * 1.1, color: "text", align: "right" });
      }
    }

    const sx = props.invertX ? -1 : 1, sy = props.invertY ? -1 : 1;
    const pos = (t) => {
      const lat = sample(frame, props.latChannel, t, props.smoothing);
      const lon = sample(frame, props.lonChannel, t, props.smoothing);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      const k = R / props.max;
      let x = lat * k * sx, y = lon * k * sy;
      const m = Math.hypot(x, y);
      if (m > R) { x *= R / m; y *= R / m; }
      return { x: cx + x, y: cy + y, g: Math.hypot(lat, lon) };
    };

    const dotR = R * 0.07;
    if (props.trail > 0) {
      const steps = 24;
      for (let i = steps; i >= 1; i--) {
        const p = pos(frame.t - (props.trail * i) / steps);
        if (!p) continue;
        ctx.globalAlpha = 0.5 * (1 - i / (steps + 1));
        ctx.beginPath();
        ctx.arc(p.x, p.y, dotR * 0.6, 0, Math.PI * 2);
        ctx.fillStyle = color(theme, props.dot);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    const p = pos(frame.t);
    if (p) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, dotR, 0, Math.PI * 2);
      ctx.fillStyle = color(theme, props.dot);
      ctx.fill();
      if (props.showValue) {
        const s = R * 0.16;
        drawText(ctx, theme, `${p.g.toFixed(2)} G`, cx + R, cy + R, { role: "number", size: s, color: "text", align: "right" });
      }
    }
  },
});

/** Lateral and longitudinal G as two stacked numbers with small labels (sizes, not signs). */
function drawSideValues(ctx, theme, area, props, frame) {
  let box = area;
  if (props.sidePanel) {
    ctx.save();
    ctx.translate(area.x, area.y);
    const inner = drawPanel(ctx, area.w, area.h, theme);
    ctx.restore();
    box = { x: area.x + inner.x, y: area.y + inner.y, w: inner.w, h: inner.h };
  }
  const rows = [[props.latChannel, props.latLabel], [props.lonChannel, props.lonLabel]];
  const rowH = box.h / 2;
  const dec = Math.max(0, Math.round(props.sideDecimals ?? 1));
  const widest = "0." + "0".repeat(Math.max(1, dec));
  const ls = rowH * 0.24;
  const ns = fitSize(ctx, theme, "number", widest, box.w, ((rowH - ls * 1.2) / CAP) * 0.95);
  rows.forEach(([ref, label], i) => {
    const v = sample(frame, ref, frame.t, props.smoothing);
    const text = Number.isFinite(v) ? Math.abs(v).toFixed(dec) : "-";
    const y = box.y + i * rowH;
    const cx = box.x + box.w / 2;
    drawText(ctx, theme, text, cx, y + ns * CAP, { role: "number", size: ns, color: "text", align: "center" });
    if (label) drawText(ctx, theme, label, cx, y + ns * CAP + ls * 1.15, { role: "label", size: ls, color: "muted", align: "center" });
  });
}

function sample(frame, ref, t, smoothing) {
  const ch = frame.channel(ref, smoothing);
  return ch ? ch.at(t) : NaN;
}
