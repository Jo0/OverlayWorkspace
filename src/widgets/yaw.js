// Yaw rate elements.
//
// Balance meter: a bar centered on zero, understeer one way and oversteer
// the other, from the worked-out @balance channel (yaw rate against what the
// steering asks for, src/core/yaw.js). Point it at @slide (yaw rate against
// the car's path) or at @yaw_rate itself for a plain left/right rotation bar.
//
// Rotation: the car from above with an arrow around it, as long as the car
// is rotating fast, and a thin arc for what the steering asks for; the arrow
// takes the balance color, so pushing and the rear stepping out show at a
// glance.

import { widgets } from "../core/registry.js";
import { color } from "../core/theme.js";
import { formatNumber } from "../core/units.js";
import { CAP, drawPanel, drawText, fitSize, measureText, shapePath } from "../render/draw.js";
import { P } from "./common.js";

const TOP = -Math.PI / 2;
const CHANNEL_HINT = "@balance compares the rotation with the steering, @slide with the car's path; @yaw_rate shows the rotation itself (set the end labels to R and L).";

/** Color for a balance value: under, neutral or over. */
function balanceColor(theme, b, props) {
  if (!Number.isFinite(b)) return color(theme, "muted");
  if (b > props.deadband) return color(theme, props.overColor);
  if (b < -props.deadband) return color(theme, props.underColor);
  return color(theme, props.neutralColor);
}

widgets.register({
  id: "balance",
  label: "Balance meter (understeer/oversteer)",
  description: "A bar centered on zero: understeer one way, oversteer the other, from yaw rate against what the steering asks for (@balance). Can also show @slide or plain yaw rate. Needs steering angle and yaw rate channels.",
  defaults: {
    w: 900,
    h: 170,
    props: {
      channel: "@balance", range: 20, deadband: 3, smoothing: 0.3, flip: false,
      lowLabel: "UNDER", highLabel: "OVER", underColor: "#4DA3FF", neutralColor: "good", overColor: "bad",
      showValue: false, decimals: 0, panel: true,
    },
  },
  props: [
    { ...P.channel("Channel"), hint: CHANNEL_HINT },
    P.smoothing(),
    { key: "range", label: "Full scale (deg/s each way)", type: "number", min: 1, max: 200, step: 1 },
    { key: "deadband", label: "Neutral within (deg/s)", type: "number", min: 0, max: 50, step: 0.5 },
    { key: "flip", label: "Swap sides", type: "bool" },
    { key: "lowLabel", label: "Negative end label", type: "text" },
    { key: "highLabel", label: "Positive end label", type: "text" },
    P.color("underColor", "Negative color (understeer)"),
    P.color("neutralColor", "Neutral color"),
    P.color("overColor", "Positive color (oversteer)"),
    { key: "showValue", label: "Show the number", type: "bool" },
    P.decimals,
    P.panel,
  ],
  draw(ctx, { w, h, props, theme, frame }) {
    const box = props.panel ? drawPanel(ctx, w, h, theme) : { x: 0, y: 0, w, h };
    const v = frame.value(props.channel, props.smoothing);
    const s = props.flip ? -1 : 1;
    const labelSize = Math.min(box.h * 0.42, box.w * 0.07);
    const lw = props.lowLabel ? measure(ctx, theme, props.lowLabel, labelSize) : 0;
    const hw = props.highLabel ? measure(ctx, theme, props.highLabel, labelSize) : 0;
    const gap = labelSize * 0.6;
    // Labels sit at the ends, on the side their values fill toward.
    const leftLabel = s > 0 ? props.lowLabel : props.highLabel, rightLabel = s > 0 ? props.highLabel : props.lowLabel;
    const left = box.x + (s > 0 ? lw : hw) + (leftLabel ? gap : 0), right = box.x + box.w - (s > 0 ? hw : lw) - (rightLabel ? gap : 0);
    const valueH = props.showValue ? box.h * 0.38 : 0;
    const barH = Math.max(4, Math.min((box.h - valueH) * 0.42, box.h * 0.4));
    const by = box.y + (box.h - valueH - barH) / 2;
    const cx = (left + right) / 2, half = Math.max(1, (right - left) / 2);

    shapePath(ctx, "rounded", left, by, right - left, barH, { radius: barH / 2 });
    ctx.fillStyle = color(theme, "grid");
    ctx.fill();
    const col = balanceColor(theme, v, props);
    if (Number.isFinite(v)) {
      const f = Math.max(-1, Math.min(1, v / props.range)) * s;
      const x = cx + f * half;
      ctx.save();
      shapePath(ctx, "rounded", left, by, right - left, barH, { radius: barH / 2 });
      ctx.clip();
      ctx.fillStyle = col;
      ctx.fillRect(Math.min(cx, x), by, Math.abs(x - cx), barH);
      ctx.restore();
      // A marker at the value, so a small one still shows.
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(Math.max(left + barH / 2, Math.min(right - barH / 2, x)), by + barH / 2, barH * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
    // Center mark.
    ctx.fillStyle = color(theme, "text");
    ctx.fillRect(cx - Math.max(1, barH * 0.06), by - barH * 0.3, Math.max(2, barH * 0.12), barH * 1.6);

    const ly = by + (barH + labelSize * CAP) / 2;
    const tint = (label) => (!Number.isFinite(v) ? "muted" : label === props.highLabel ? (v > props.deadband ? props.overColor : "muted") : (v < -props.deadband ? props.underColor : "muted"));
    if (leftLabel) drawText(ctx, theme, leftLabel, box.x, ly, { role: "label", size: labelSize, color: tint(leftLabel) });
    if (rightLabel) drawText(ctx, theme, rightLabel, box.x + box.w, ly, { role: "label", size: labelSize, color: tint(rightLabel), align: "right" });
    if (props.showValue) {
      const size = fitSize(ctx, theme, "number", "-00°/s", box.w * 0.5, (valueH * 0.85) / CAP);
      const text = Number.isFinite(v) ? `${formatNumber(v, props.decimals)}°/s` : "--";
      drawText(ctx, theme, text, cx, box.y + box.h - (valueH - size * CAP) / 2, { role: "number", size, color: "text", align: "center" });
    }
  },
});

function measure(ctx, theme, text, size) {
  return measureText(ctx, theme, "label", size, text);
}

widgets.register({
  id: "yaw",
  needs: ["yawChannel"],
  label: "Rotation (yaw rate)",
  description: "The car from above with an arrow around it showing how fast it's rotating, a thin arc for what the steering asks for, and the arrow colored by balance (understeer or oversteer). Needs a yaw rate channel; steering angle adds the target and colors.",
  defaults: {
    w: 440,
    h: 500,
    props: {
      yawChannel: "@yaw_rate", targetChannel: "@yaw_target", balanceChannel: "@balance",
      direction: "auto", max: 80, smoothing: 0.3, showTarget: true,
      deadband: 3, underColor: "#4DA3FF", neutralColor: "text", overColor: "bad", targetColor: "muted", carColor: "muted",
      showValue: true, decimals: 0, panel: true,
    },
  },
  props: [
    { key: "yawChannel", label: "Yaw rate", type: "channel" },
    { key: "targetChannel", label: "What the steering asks for (empty = off)", type: "channel" },
    { key: "balanceChannel", label: "Balance, for the arrow color (empty = one color)", type: "channel" },
    { key: "direction", label: "A positive yaw rate turns", type: "select", options: [
      { value: "auto", label: "Work it out from the steering (else left)" },
      { value: "left", label: "Left" },
      { value: "right", label: "Right" }] },
    { key: "max", label: "Rotation for a half-circle arrow (deg/s)", type: "number", min: 5, max: 300, step: 5 },
    P.smoothing(),
    { key: "showTarget", label: "Show what the steering asks for", type: "bool" },
    { key: "deadband", label: "Neutral within (deg/s)", type: "number", min: 0, max: 50, step: 0.5 },
    P.color("underColor", "Understeer color"),
    P.color("neutralColor", "Neutral color"),
    P.color("overColor", "Oversteer color"),
    P.color("targetColor", "Steering target color"),
    P.color("carColor", "Car color"),
    { key: "showValue", label: "Show the yaw rate", type: "bool" },
    P.decimals,
    P.panel,
  ],
  draw(ctx, { w, h, props, theme, frame }) {
    const box = props.panel ? drawPanel(ctx, w, h, theme) : { x: 0, y: 0, w, h };
    // +1 when a positive reading is a left turn.
    const model = frame.session && frame.session.yawModel;
    const sign = props.direction === "right" ? -1 : props.direction === "left" ? 1 : model ? model.yawSign : 1;
    const yaw = frame.value(props.yawChannel, props.smoothing) * sign;
    const target = props.showTarget && props.targetChannel ? frame.value(props.targetChannel, props.smoothing) * sign : NaN;
    const bal = props.balanceChannel ? frame.value(props.balanceChannel, props.smoothing) : NaN;

    const textH = props.showValue ? box.h * 0.15 : 0;
    const cx = box.x + box.w / 2, cy = box.y + (box.h - textH) / 2;
    const R = Math.max(4, Math.min(box.w, box.h - textH) / 2 * 0.86);
    const arrowW = R * 0.12;
    const sweep = (r) => (Math.max(-1, Math.min(1, r / props.max)) * Math.PI); // a half circle at max

    // Faint track for the arrow.
    ctx.lineCap = "butt";
    ctx.strokeStyle = color(theme, "grid");
    ctx.lineWidth = arrowW;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();

    // The car, nose up.
    const carW = R * 0.5, carL = R * 0.98;
    ctx.fillStyle = color(theme, props.carColor);
    shapePath(ctx, "rounded", cx - carW / 2, cy - carL / 2, carW, carL, { radius: carW * 0.32 });
    ctx.fill();
    ctx.fillStyle = color(theme, "panel");
    shapePath(ctx, "rounded", cx - carW * 0.36, cy - carL * 0.2, carW * 0.72, carL * 0.16, { radius: carW * 0.08 }); // windshield
    ctx.fill();
    shapePath(ctx, "rounded", cx - carW * 0.34, cy + carL * 0.22, carW * 0.68, carL * 0.1, { radius: carW * 0.06 }); // rear window
    ctx.fill();

    // What the steering asks for: a thin arc with a tick at its end.
    if (Number.isFinite(target) && Math.abs(target) > 1.5) {
      const a = sweep(target), rr = R + arrowW * 0.95;
      ctx.strokeStyle = color(theme, props.targetColor);
      ctx.lineWidth = Math.max(2, arrowW * 0.3);
      ctx.beginPath();
      ctx.arc(cx, cy, rr, TOP, TOP - a, a > 0);
      ctx.stroke();
      const e = TOP - a;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(e) * (rr - arrowW * 0.5), cy + Math.sin(e) * (rr - arrowW * 0.5));
      ctx.lineTo(cx + Math.cos(e) * (rr + arrowW * 0.5), cy + Math.sin(e) * (rr + arrowW * 0.5));
      ctx.stroke();
    }

    // The rotation arrow: counterclockwise from the nose for a left turn.
    if (Number.isFinite(yaw) && Math.abs(yaw) > 0.5) {
      const a = sweep(yaw), dir = Math.sign(a);
      const head = Math.min(Math.abs(a), arrowW * 1.6 / R); // the head's share of the arc
      const end = TOP - a, shaftEnd = TOP - (a - dir * head);
      const col = props.balanceChannel ? balanceColor(theme, bal, props) : color(theme, props.neutralColor);
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = arrowW;
      ctx.beginPath();
      ctx.arc(cx, cy, R, TOP, shaftEnd, dir > 0);
      ctx.stroke();
      // Head: a triangle from the shaft's end to the tip, along the circle.
      const n = (ang) => [Math.cos(ang), Math.sin(ang)];
      const [bx, byy] = n(shaftEnd), [tx, ty] = n(end);
      ctx.beginPath();
      ctx.moveTo(cx + bx * (R - arrowW * 1.1), cy + byy * (R - arrowW * 1.1));
      ctx.lineTo(cx + bx * (R + arrowW * 1.1), cy + byy * (R + arrowW * 1.1));
      ctx.lineTo(cx + tx * R, cy + ty * R);
      ctx.closePath();
      ctx.fill();
    }
    // Nose mark at 12 o'clock, where every arc starts.
    ctx.fillStyle = color(theme, "text");
    ctx.fillRect(cx - Math.max(1, arrowW * 0.12), cy - R - arrowW * 0.8, Math.max(2, arrowW * 0.24), arrowW * 1.6);

    if (props.showValue) {
      const size = fitSize(ctx, theme, "number", "00°/s L", box.w * 0.9, (textH * 0.85) / CAP);
      let text = "--";
      if (Number.isFinite(yaw)) {
        const s = formatNumber(Math.abs(yaw), props.decimals);
        text = Number(s) === 0 ? "0°/s" : `${s}°/s ${yaw > 0 ? "L" : "R"}`;
      }
      drawText(ctx, theme, text, cx, box.y + box.h - (textH - size * CAP) / 2, { role: "number", size, color: "text", align: "center" });
    }
  },
});
