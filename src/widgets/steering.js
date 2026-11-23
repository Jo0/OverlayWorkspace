// Steering wheel: a wheel that turns with the steering angle, a stripe at
// 12 o'clock, and arcs outside the rim showing how far it has turned (a
// second arc past one full turn, where the wheel alone would look straight
// again), with the angle in degrees underneath. The angle can also be shown
// at the front wheels, using the steering ratio.

import { widgets } from "../core/registry.js";
import { color } from "../core/theme.js";
import { steeringSign } from "../core/steering.js";
import { formatNumber } from "../core/units.js";
import { CAP, drawPanel, drawText, fitSize } from "../render/draw.js";
import { P, displayValue } from "./common.js";

const TOP = -Math.PI / 2;

widgets.register({
  id: "steering",
  label: "Steering wheel",
  description: "A steering wheel that turns with the steering angle, with arcs showing how far it has turned and the angle underneath (at the wheel, or at the front wheels using the steering ratio).",
  defaults: {
    w: 380,
    h: 440,
    props: {
      channel: "@steering", direction: "auto", style: "flat", rim: 13,
      rimColor: "text", spokeColor: "muted", markerColor: "accent",
      turnArc: true, arcColor: "accent",
      valueText: "steering", ratio: 13.5, decimals: 0, smoothing: 0, panel: false,
    },
  },
  props: [
    P.channel("Steering angle"),
    P.smoothing(),
    { key: "direction", label: "A positive angle turns", type: "select", options: [
      { value: "auto", label: "Work it out from wheel speeds (else left)" },
      { value: "left", label: "Left" },
      { value: "right", label: "Right" }] },
    { key: "style", label: "Wheel", type: "select", options: [{ value: "flat", label: "Flat bottom" }, { value: "round", label: "Round" }] },
    { key: "rim", label: "Rim thickness (% of size)", type: "number", min: 4, max: 30, step: 1 },
    P.color("rimColor", "Rim color"),
    P.color("spokeColor", "Spoke and hub color"),
    P.color("markerColor", "Top stripe color"),
    { key: "turnArc", label: "Arcs showing how far it has turned", type: "bool" },
    P.color("arcColor", "Arc color"),
    { key: "valueText", label: "Angle text", type: "select", options: [
      { value: "steering", label: "At the steering wheel" },
      { value: "road", label: "At the front wheels (angle ÷ ratio)" },
      { value: "none", label: "None" }] },
    { key: "ratio", label: "Steering ratio (degrees at the wheel per degree at the tires)", type: "number", min: 1, max: 30, step: 0.1 },
    P.decimals,
    P.panel,
  ],
  draw(ctx, { w, h, props, theme, frame, cache }) {
    const box = props.panel ? drawPanel(ctx, w, h, theme) : { x: 0, y: 0, w, h };

    // +1 when a positive angle is a left turn.
    let sign = props.direction === "right" ? -1 : 1;
    if (props.direction === "auto") {
      let found = cache.get("steering");
      if (!found || found.session !== frame.session || found.channel !== props.channel) {
        found = { session: frame.session, channel: props.channel, sign: steeringSign(frame.session, { channel: props.channel }) };
        cache.set("steering", found);
      }
      sign = found.sign || 1;
    }
    const raw = displayValue(frame, props.channel, "deg", props.smoothing);
    const turn = Number.isFinite(raw) ? raw * sign : NaN; // degrees, left positive

    const textH = props.valueText === "none" ? 0 : box.h * 0.15;
    const cx = box.x + box.w / 2, cy = box.y + (box.h - textH) / 2;
    const outer = Math.max(1, Math.min(box.w, box.h - textH) / 2);
    const ringW = props.turnArc ? outer * 0.045 : 0, gap = props.turnArc ? outer * 0.035 : 0;
    const ro = outer - 2 * (ringW + gap); // the rim's outside edge; room kept for both arcs
    const rimW = Math.max(1, ro * 2 * (props.rim / 100));
    const R = ro - rimW / 2;

    if (props.turnArc) {
      ctx.lineCap = "butt";
      ctx.lineWidth = ringW;
      const r0 = ro + gap + ringW / 2;
      ctx.strokeStyle = color(theme, "grid");
      ctx.beginPath();
      ctx.arc(cx, cy, r0, 0, Math.PI * 2);
      ctx.stroke();
      if (Number.isFinite(turn) && turn !== 0) {
        ctx.strokeStyle = color(theme, props.arcColor);
        let left = (Math.abs(turn) * Math.PI) / 180;
        for (let k = 0; k < 2 && left > 0; k++) {
          const amt = Math.min(left, Math.PI * 2 - 1e-6);
          left -= Math.PI * 2;
          ctx.beginPath();
          // Left turns run counterclockwise from the top.
          ctx.arc(cx, cy, r0 + k * (ringW + gap), TOP, turn > 0 ? TOP - amt : TOP + amt, turn > 0);
          ctx.stroke();
        }
      }
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Number.isFinite(turn) ? (-turn * Math.PI) / 180 : 0);
    const flatY = R * 0.8; // the flat bottom's chord
    const phi = Math.acos(flatY / R);

    // Spokes (left, right and down) and hub as one shape, so a see-through
    // color doesn't double up where they overlap; they stop at the rim for
    // the same reason.
    const sw = rimW * 0.85, inR = R - rimW / 2;
    const down = (props.style === "flat" ? flatY : R) - rimW / 2;
    ctx.fillStyle = color(theme, props.spokeColor);
    ctx.beginPath();
    ctx.rect(-inR, -sw / 2, inR * 2, sw);
    ctx.rect(-sw / 2, 0, sw, down);
    ctx.moveTo(R * 0.3, 0);
    ctx.arc(0, 0, R * 0.3, 0, Math.PI * 2);
    ctx.fill("nonzero");

    ctx.strokeStyle = color(theme, props.rimColor);
    ctx.lineWidth = rimW;
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (props.style === "flat") {
      ctx.arc(0, 0, R, Math.PI / 2 + phi, Math.PI * 2.5 - phi);
      ctx.closePath();
    } else ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = color(theme, props.markerColor);
    ctx.lineWidth = rimW * 1.02;
    ctx.beginPath();
    ctx.arc(0, 0, R, TOP - 0.13, TOP + 0.13);
    ctx.stroke();
    ctx.restore();

    if (textH) {
      const shown = props.valueText === "road" ? turn / (props.ratio || 1) : turn;
      const size = fitSize(ctx, theme, "number", `${"0".repeat(props.valueText === "road" ? 2 : 3)}${props.decimals > 0 ? "." + "0".repeat(props.decimals) : ""}° L`, box.w * 0.9, (textH * 0.8) / CAP);
      drawText(ctx, theme, angleText(shown, props.decimals), cx, box.y + box.h - (textH - size * CAP) / 2, { role: "number", size, color: "text", align: "center" });
    }
  },
});

/** "90° L", "12.5° R", "0°", "--". */
export function angleText(deg, decimals = 0) {
  if (!Number.isFinite(deg)) return "--";
  const s = formatNumber(Math.abs(deg), decimals);
  if (Number(s) === 0) return `${s}°`;
  return `${s}° ${deg > 0 ? "L" : "R"}`;
}
