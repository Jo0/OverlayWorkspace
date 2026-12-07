// Tachometer cluster: RPM needle on a face with ticks and a redline band, the
// gear big in a center hub, and speed and RPM as numbers in the free lower
// right of the face. The rim fills with RPM and turns red past the redline.

import { widgets } from "../core/registry.js";
import { color } from "../core/theme.js";
import { formatNumber } from "../core/units.js";
import { CAP, drawText, fitSize } from "../render/draw.js";
import { P, displayValue } from "./common.js";

widgets.register({
  id: "tach",
  needs: ["rpmChannel"],
  label: "Tachometer cluster (RPM, gear, speed)",
  description: "RPM needle and rim on a dial face, the gear big in the center, speed and RPM as numbers. Ticks can be labelled in thousands. Without a gear channel the hub shows a dash.",
  defaults: {
    w: 640,
    h: 640,
    props: {
      rpmChannel: "@rpm", min: 0, max: 8000, redline: 7000, tickStep: 1000, minorPerMajor: 2, tickDivisor: 1000, tickNote: "RPM ×1000",
      startAngle: 135, sweep: 225, smoothing: 0,
      gearChannel: "@gear", gearLabel: "GEAR",
      speedChannel: "@speed", unit: "mph", speedLabel: "MPH", rpmLabel: "RPM",
      face: "panel", tickColor: "text", subColor: "muted", fill: "accent", redlineColor: "bad", needle: "bad",
      hubColor: "#1C1E23", gearColor: "#FFFFFF",
    },
  },
  props: [
    { key: "rpmChannel", label: "RPM channel", type: "channel" },
    P.smoothing(),
    { key: "min", label: "Min RPM", type: "number", step: 100 },
    { key: "max", label: "Max RPM", type: "number", step: 100 },
    { key: "redline", label: "Redline from (0 = off)", type: "number", step: 100 },
    { key: "tickStep", label: "Major tick step", type: "number", min: 0, step: 100 },
    { key: "minorPerMajor", label: "Minor ticks per major", type: "number", min: 0, max: 10, step: 1 },
    { key: "tickDivisor", label: "Tick labels divided by", type: "number", min: 1, step: 1 },
    { key: "tickNote", label: "Note under the scale (e.g. RPM ×1000)", type: "text" },
    { key: "startAngle", label: "Start angle (deg, 0 = right)", type: "number", step: 1 },
    { key: "sweep", label: "Sweep (deg)", type: "number", min: 30, max: 330, step: 1, hint: "Keep the lower right free (start 135, sweep 225): speed and RPM numbers sit there." },
    { key: "gearChannel", label: "Gear channel (empty = no hub)", type: "channel" },
    { key: "gearLabel", label: "Gear label", type: "text" },
    { key: "speedChannel", label: "Speed channel (empty = none)", type: "channel" },
    P.unit("speedChannel"),
    { key: "speedLabel", label: "Speed label", type: "text" },
    { key: "rpmLabel", label: "RPM label (empty = no RPM number)", type: "text" },
    P.color("face", "Face"),
    P.color("tickColor", "Ticks and numbers"),
    P.color("subColor", "Small labels"),
    P.color("fill", "Rim fill"),
    P.color("redlineColor", "Redline"),
    P.color("needle", "Needle"),
    P.color("hubColor", "Hub"),
    P.color("gearColor", "Gear"),
  ],
  draw(ctx, { w, h, props, theme, frame }) {
    const R = Math.min(w, h) / 2;
    const cx = w / 2, cy = h / 2;
    const a0 = (props.startAngle * Math.PI) / 180;
    const sweep = (props.sweep * Math.PI) / 180;
    const span = props.max - props.min || 1;
    const frac = (v) => Math.max(0, Math.min(1, (v - props.min) / span));
    const ang = (v) => a0 + sweep * frac(v);
    const rpm = frame.value(props.rpmChannel, props.smoothing);
    const hasRedline = props.redline > props.min && props.redline < props.max;
    const over = hasRedline && rpm >= props.redline;

    // Rim: a dark ring that fills with RPM.
    const rimW = R * 0.075;
    const rimR = R - rimW / 2;
    ctx.lineCap = "butt";
    ctx.lineWidth = rimW;
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.beginPath();
    ctx.arc(cx, cy, rimR, 0, Math.PI * 2);
    ctx.stroke();
    if (Number.isFinite(rpm) && rpm > props.min) {
      ctx.strokeStyle = color(theme, over ? props.redlineColor : props.fill);
      ctx.beginPath();
      ctx.arc(cx, cy, rimR, a0, ang(rpm));
      ctx.stroke();
    }

    // Face, with a soft shadow and a little depth toward the edge.
    const Rf = R - rimW - R * 0.015;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = R * 0.06;
    ctx.beginPath();
    ctx.arc(cx, cy, Rf, 0, Math.PI * 2);
    ctx.fillStyle = color(theme, props.face);
    ctx.fill();
    ctx.restore();
    const shade = ctx.createRadialGradient(cx, cy - Rf * 0.3, Rf * 0.2, cx, cy, Rf);
    shade.addColorStop(0, "rgba(0,0,0,0)");
    shade.addColorStop(1, "rgba(0,0,0,0.16)");
    ctx.beginPath();
    ctx.arc(cx, cy, Rf, 0, Math.PI * 2);
    ctx.fillStyle = shade;
    ctx.fill();

    // Redline band just inside the face edge.
    const bandW = R * 0.05;
    if (hasRedline) {
      ctx.lineWidth = bandW;
      ctx.strokeStyle = color(theme, props.redlineColor);
      ctx.beginPath();
      ctx.arc(cx, cy, Rf - bandW / 2 - R * 0.01, ang(props.redline), a0 + sweep);
      ctx.stroke();
    }

    // Ticks and labels.
    const tickOut = Rf - R * 0.015;
    if (props.tickStep > 0) {
      const minor = Math.max(0, Math.round(props.minorPerMajor));
      const step = minor ? props.tickStep / minor : props.tickStep;
      const ls = R * 0.12;
      const labelR = tickOut - R * 0.21;
      ctx.strokeStyle = color(theme, props.tickColor);
      for (let k = 0, v = props.min; v <= props.max + 1e-9; k++, v = props.min + k * step) {
        const major = !minor || k % minor === 0;
        const a = ang(v);
        const len = major ? R * 0.1 : R * 0.05;
        ctx.lineWidth = major ? R * 0.022 : R * 0.011;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * tickOut, cy + Math.sin(a) * tickOut);
        ctx.lineTo(cx + Math.cos(a) * (tickOut - len), cy + Math.sin(a) * (tickOut - len));
        ctx.stroke();
        if (major) {
          const text = formatNumber(v / (props.tickDivisor || 1), 0);
          drawText(ctx, theme, text, cx + Math.cos(a) * labelR, cy + Math.sin(a) * labelR + (ls * CAP) / 2, { role: "number", size: ls, color: props.tickColor, align: "center" });
        }
      }
    }

    // Needle: a tapered wedge on the outer part of the face (the hub covers the middle).
    if (Number.isFinite(rpm)) {
      const a = ang(rpm);
      const r1 = R * 0.44, r2 = tickOut;
      const ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
      const b = R * 0.035, t = R * 0.008;
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.4)";
      ctx.shadowBlur = R * 0.03;
      ctx.beginPath();
      ctx.moveTo(cx + ux * r1 + nx * b, cy + uy * r1 + ny * b);
      ctx.lineTo(cx + ux * r2 + nx * t, cy + uy * r2 + ny * t);
      ctx.lineTo(cx + ux * r2 - nx * t, cy + uy * r2 - ny * t);
      ctx.lineTo(cx + ux * r1 - nx * b, cy + uy * r1 - ny * b);
      ctx.closePath();
      ctx.fillStyle = color(theme, props.needle);
      ctx.fill();
      ctx.restore();
    }

    // Hub with the gear.
    if (props.gearChannel) {
      const hr = R * 0.4;
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = R * 0.04;
      ctx.beginPath();
      ctx.arc(cx, cy, hr, 0, Math.PI * 2);
      ctx.fillStyle = color(theme, props.hubColor);
      ctx.fill();
      ctx.restore();
      const g = frame.value(props.gearChannel);
      const known = Number.isFinite(g);
      const gear = !known ? "-" : Math.round(g) === 0 ? "N" : String(Math.round(g));
      // A dash in a wide font is a slab: draw "no gear" smaller.
      const gs = fitSize(ctx, theme, "number", "0", hr * 1.2, (hr * 1.0) / CAP) * (known ? 1 : 0.5);
      const ls = hr * 0.2;
      const top = cy - (gs * CAP + (props.gearLabel ? ls * 1.3 : 0)) / 2;
      drawText(ctx, theme, gear, cx, top + gs * CAP, { role: "number", size: gs, color: props.gearColor, align: "center" });
      if (props.gearLabel) drawText(ctx, theme, props.gearLabel, cx, top + gs * CAP + ls * 1.3, { role: "label", size: ls, color: props.redlineColor, align: "center" });
    }

    // Speed: lower right, right-aligned.
    if (props.speedChannel) {
      const v = displayValue(frame, props.speedChannel, props.unit);
      const ss = fitSize(ctx, theme, "number", "000", R * 0.42, (R * 0.2) / CAP);
      const x = cx + R * 0.72, y = cy + R * 0.38;
      drawText(ctx, theme, Number.isFinite(v) ? formatNumber(v, 0) : "-", x, y, { role: "number", size: ss, color: props.tickColor, align: "right" });
      if (props.speedLabel) drawText(ctx, theme, props.speedLabel, x, y + R * 0.11, { role: "label", size: R * 0.075, color: props.redlineColor, align: "right" });
    }

    // RPM number and the scale note: bottom.
    if (props.rpmLabel) {
      const rs = fitSize(ctx, theme, "number", "0000", R * 0.5, (R * 0.15) / CAP);
      const x = cx + R * 0.16, y = cy + R * 0.6;
      drawText(ctx, theme, Number.isFinite(rpm) ? formatNumber(Math.round(rpm / 10) * 10, 0) : "-", x, y, { role: "number", size: rs, color: props.tickColor, align: "center" });
      drawText(ctx, theme, props.rpmLabel, x, y + R * 0.1, { role: "label", size: R * 0.065, color: props.subColor, align: "center" });
    }
    if (props.tickNote) drawText(ctx, theme, props.tickNote, cx + R * 0.16, cy + R * 0.8, { role: "label", size: R * 0.05, color: props.subColor, align: "center" });
  },
});
