// Shift lights: a row of lights that fill green, then amber, then red as RPM
// climbs, and all flash at the shift point; optionally the gear beside them.

import { widgets } from "../core/registry.js";
import { color } from "../core/theme.js";
import { CAP, drawPanel, drawText, fitSize, shapePath } from "../render/draw.js";
import { P } from "./common.js";

widgets.register({
  id: "shiftlights",
  label: "Shift lights (RPM)",
  description: "A row of lights filling green, amber, red as RPM rises from the first light to the shift point, all flashing at the shift point. Optional gear number when the data has a gear channel.",
  defaults: {
    w: 1000,
    h: 150,
    props: {
      channel: "@rpm", startRpm: 4500, shiftRpm: 7000, lights: 10, mirror: false,
      greenShare: 50, amberShare: 30,
      lowColor: "good", midColor: "accent", highColor: "bad", flashColor: "#4DA3FF", offColor: "grid",
      flashRate: 8, lightShape: "round",
      gearChannel: "@gear", showGear: true, showRpm: false, panel: true,
    },
  },
  props: [
    P.channel("RPM"),
    { key: "startRpm", label: "First light at (RPM)", type: "number", min: 0, step: 100 },
    { key: "shiftRpm", label: "Shift point: all lights, flashing (RPM)", type: "number", min: 0, step: 100 },
    { key: "lights", label: "Lights", type: "number", min: 2, max: 30, step: 1 },
    { key: "mirror", label: "Fill from both ends toward the middle", type: "bool" },
    { key: "greenShare", label: "Green part (% of the lights)", type: "number", min: 0, max: 100, step: 5 },
    { key: "amberShare", label: "Amber part (% of the lights)", type: "number", min: 0, max: 100, step: 5 },
    P.color("lowColor", "Green color"),
    P.color("midColor", "Amber color"),
    P.color("highColor", "Red color"),
    P.color("flashColor", "Shift-point flash color"),
    P.color("offColor", "Unlit color"),
    { key: "flashRate", label: "Flashes per second (0 = steady)", type: "number", min: 0, max: 20, step: 1 },
    { key: "lightShape", label: "Light shape", type: "select", options: [{ value: "round", label: "Round" }, { value: "bar", label: "Rounded bar" }] },
    { key: "gearChannel", label: "Gear (empty = off)", type: "channel" },
    { key: "showGear", label: "Show the gear", type: "bool" },
    { key: "showRpm", label: "Show the RPM number", type: "bool" },
    P.panel,
  ],
  draw(ctx, { w, h, props, theme, frame }) {
    const box = props.panel ? drawPanel(ctx, w, h, theme) : { x: 0, y: 0, w, h };
    const rpm = frame.value(props.channel);
    const gear = props.showGear && props.gearChannel ? frame.value(props.gearChannel) : NaN;
    const hasGear = props.showGear && props.gearChannel && frame.session && frame.session.channel(props.gearChannel);
    const n = Math.max(2, Math.round(props.lights));

    // Gear on the right, RPM under the lights.
    const gearW = hasGear ? Math.min(box.h * 1.1, box.w * 0.2) : 0;
    const rpmH = props.showRpm ? box.h * 0.3 : 0;
    const area = { x: box.x, y: box.y, w: box.w - (gearW ? gearW + box.h * 0.15 : 0), h: box.h - rpmH };

    const span = props.shiftRpm - props.startRpm;
    const frac = Number.isFinite(rpm) && span > 0 ? (rpm - props.startRpm) / span : -1;
    const atShift = Number.isFinite(rpm) && rpm >= props.shiftRpm;
    const flashOn = !atShift || !(props.flashRate > 0) || Math.floor(frame.t * props.flashRate * 2) % 2 === 0;
    const green = props.greenShare / 100, amber = props.amberShare / 100;
    const half = props.mirror ? Math.ceil(n / 2) : n;

    const gap = area.w / n * 0.22;
    const size = Math.min((area.w - gap * (n - 1)) / n, area.h);
    const total = size * n + gap * (n - 1);
    const x0 = area.x + (area.w - total) / 2, y0 = area.y + (area.h - size) / 2;
    for (let i = 0; i < n; i++) {
      // Position along the fill: 0 is the first light to come on.
      const k = props.mirror ? Math.min(i, n - 1 - i) : i;
      const pos = (k + 1) / half;
      const lit = atShift || frac >= (k + 0.5) / half;
      let col = props.offColor;
      if (lit) {
        if (atShift) col = flashOn ? props.flashColor : props.offColor;
        else col = pos <= green + 1e-9 ? props.lowColor : pos <= green + amber + 1e-9 ? props.midColor : props.highColor;
      }
      ctx.fillStyle = color(theme, col);
      const x = x0 + i * (size + gap);
      if (props.lightShape === "bar") {
        shapePath(ctx, "rounded", x, area.y + area.h * 0.12, size, area.h * 0.76, { radius: size * 0.25 });
      } else {
        ctx.beginPath();
        ctx.arc(x + size / 2, y0 + size / 2, size / 2, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    if (gearW) {
      const gs = fitSize(ctx, theme, "number", "0", gearW, (box.h * 0.9) / CAP);
      const text = !Number.isFinite(gear) ? "-" : Math.round(gear) === 0 ? "N" : Math.round(gear) < 0 ? "R" : String(Math.round(gear));
      drawText(ctx, theme, text, box.x + box.w - gearW / 2, box.y + (box.h + gs * CAP) / 2, { role: "number", size: gs, color: atShift ? props.highColor : "text", align: "center" });
    }
    if (rpmH) {
      const rs = Math.min(rpmH * 0.8 / CAP, area.w);
      drawText(ctx, theme, Number.isFinite(rpm) ? String(Math.round(rpm / 10) * 10) : "--", area.x + area.w / 2, box.y + box.h - (rpmH - rs * CAP) / 2, { role: "number", size: rs, color: "muted", align: "center" });
    }
  },
});
