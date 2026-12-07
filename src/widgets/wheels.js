// Wheels and tires: the car from above, front at the top, with each tire
// colored by wheel slip (wheelspin, lockup) from per-wheel speeds, or by tire
// temperature when there is any, and an outboard readout per corner: tire
// temperature, tire pressure, and slip or wheel speed.
//
// Per-corner props are patterns, "{c}" standing for fl, fr, rl, rr, so one
// setting covers all four ("@tire_pressure_{c}"). Tire temperature can be one
// per tire or three zones across the tread from infrared sensors
// ("@tire_temp_{c}_{z}", {z} = inner, middle, outer); zones are drawn as
// stripes with inner toward the car's center line.

import { widgets } from "../core/registry.js";
import { hasChannel } from "../core/needs.js";
import { cornerRef } from "../core/channel-list.js";
import { color } from "../core/theme.js";
import { calibrateWheels, wheelSlipAt, WHEEL_CORNERS } from "../core/wheels.js";
import { convert, formatNumber } from "../core/units.js";
import { drawPanel, drawText, shapePath, CAP } from "../render/draw.js";
import { P } from "./common.js";

const ZONES = ["inner", "middle", "outer"];

// Layout-preview values (base units: kPa, °C) for tire data the session doesn't have.
const SAMPLE = {
  pressure: { fl: 228, fr: 231, rl: 221, rr: 224 },
  // Inner, middle, outer: fronts hot on the inside (negative camber), rears cool.
  temp: { fl: [104, 92, 82], fr: [99, 90, 84], rl: [66, 62, 57], rr: [69, 64, 58] },
};

widgets.register({
  id: "wheels",
  needs: ["wheelChannel", "pressureChannel", "tempChannel", "tempZoneChannel"],
  label: "Wheels and tires",
  description: "The car from above: each tire colored by wheelspin or lockup (from per-wheel speeds), or by tire temperature, with tire temperature, pressure and slip next to each corner. Tire data shows once a session has it; per-corner channels use {c} for fl, fr, rl, rr.",
  defaults: {
    w: 560,
    h: 520,
    props: {
      fill: "auto",
      wheelChannel: "@wheel_speed_{c}", refChannel: "@speed", yawChannel: "@yaw_rate",
      trackWidth: 1.52, slipThreshold: 10, spinColor: "accent", lockColor: "bad",
      wheelText: "slip", speedUnit: "mph",
      pressureChannel: "@tire_pressure_{c}", pressureUnit: "psi", pressureDecimals: 1, pressureLow: 0, pressureHigh: 0,
      tempChannel: "@tire_temp_{c}", tempZoneChannel: "@tire_temp_{c}_{z}", tempUnit: "°F", tempIdealLow: 150, tempIdealHigh: 200,
      coldColor: "#4DA3FF", idealColor: "good", hotColor: "bad",
      body: true, sample: false, panel: true,
    },
  },
  props: [
    { key: "fill", label: "Tire color shows", type: "select", options: [
      { value: "auto", label: "Temperature when there is any, else slip" },
      { value: "slip", label: "Wheel slip" },
      { value: "temp", label: "Tire temperature" },
      { value: "none", label: "Nothing (plain tires)" }] },
    { key: "wheelChannel", label: "Wheel speeds", type: "cornerChannel" },
    { key: "refChannel", label: "Car speed to compare with", type: "channel" },
    { key: "yawChannel", label: "Yaw rate (corrects for cornering; empty = off)", type: "channel" },
    { key: "trackWidth", label: "Track width (m)", type: "number", min: 0.5, max: 3, step: 0.01 },
    { key: "slipThreshold", label: "Slip shown from (%)", type: "number", min: 1, max: 100, step: 1 },
    P.color("spinColor", "Wheelspin color"),
    P.color("lockColor", "Lockup color"),
    { key: "wheelText", label: "Wheel text", type: "select", options: [{ value: "slip", label: "Slip %" }, { value: "speed", label: "Wheel speed" }, { value: "none", label: "None" }] },
    { key: "speedUnit", label: "Wheel speed unit", type: "unit", of: "wheelChannel" },
    { key: "pressureChannel", label: "Tire pressures (empty = off)", type: "cornerChannel" },
    { key: "pressureUnit", label: "Pressure unit", type: "unit", of: "pressureChannel" },
    { key: "pressureDecimals", label: "Pressure decimals", type: "number", min: 0, max: 2, step: 1 },
    { key: "pressureLow", label: "Pressure low warning (0 = off)", type: "number", min: 0, step: 0.5 },
    { key: "pressureHigh", label: "Pressure high warning (0 = off)", type: "number", min: 0, step: 0.5 },
    { key: "tempChannel", label: "Tire temps, one per tire (empty = off)", type: "cornerChannel" },
    { key: "tempZoneChannel", label: "Tire temps, inner/middle/outer (empty = off)", type: "cornerChannel" },
    { key: "tempUnit", label: "Temperature unit", type: "unit", of: "tempChannel" },
    { key: "tempIdealLow", label: "Ideal temperature from", type: "number", step: 1 },
    { key: "tempIdealHigh", label: "Ideal temperature to", type: "number", step: 1 },
    P.color("coldColor", "Cold color"),
    P.color("idealColor", "Ideal color"),
    P.color("hotColor", "Hot color"),
    { key: "body", label: "Car outline", type: "bool" },
    { key: "sample", label: "Sample tire data where there's none (layout preview; never exported)", type: "bool" },
    P.panel,
  ],
  draw(ctx, { w, h, props, theme, frame, cache }) {
    const box = props.panel ? drawPanel(ctx, w, h, theme) : { x: 0, y: 0, w, h };
    const session = frame.session;
    const sample = props.sample && !frame.exporting;

    // Calibration is per session and per channel choice.
    const key = [props.wheelChannel, props.refChannel, props.yawChannel, props.trackWidth].join("|");
    let cal = cache.get("wheels");
    if (!cal || cal.session !== session || cal.key !== key) {
      cal = { session, key, value: calibrateWheels(session, { refChannel: props.refChannel, wheelChannel: props.wheelChannel, yawChannel: props.yawChannel, trackWidth: props.trackWidth }) };
      cache.set("wheels", cal);
    }
    const slip = cal.value ? wheelSlipAt(cal.value, frame.t, { trackWidth: props.trackWidth }) : null;

    const corners = {};
    for (const c of WHEEL_CORNERS) {
      const zones = props.tempZoneChannel ? ZONES.map((z) => frame.value(cornerRef(props.tempZoneChannel, c, z))) : [NaN, NaN, NaN];
      let zoned = zones.some(Number.isFinite);
      let temp = props.tempChannel ? frame.value(cornerRef(props.tempChannel, c)) : NaN;
      let zonesC = zones;
      if (!zoned && !Number.isFinite(temp) && sample && (props.tempZoneChannel || props.tempChannel)) {
        if (props.tempZoneChannel) { zonesC = SAMPLE.temp[c]; zoned = true; } else temp = SAMPLE.temp[c][1];
      }
      if (!Number.isFinite(temp) && zoned) temp = avg(zonesC);
      let pressure = props.pressureChannel ? frame.value(cornerRef(props.pressureChannel, c)) : NaN;
      if (!Number.isFinite(pressure) && sample && props.pressureChannel) pressure = SAMPLE.pressure[c];
      corners[c] = { temp, zones: zoned ? zonesC : null, pressure, speed: slip ? slip[c].speed : NaN, slip: slip ? slip[c].slip : NaN };
    }
    const anyTemp = WHEEL_CORNERS.some((c) => Number.isFinite(corners[c].temp));
    const fillBy = props.fill === "auto" ? (anyTemp ? "temp" : "slip") : props.fill;

    // Layout: text columns either side only when the data gives them
    // something to write (or sample tire data stands in for it), so tire
    // channels the data doesn't have don't squeeze the car.
    const has = (ref) => !!ref && hasChannel(frame.session, ref);
    const showText = (props.wheelText !== "none" && has(props.wheelChannel))
      || has(props.pressureChannel) || has(props.tempChannel) || has(props.tempZoneChannel)
      || (sample && !!(props.pressureChannel || props.tempChannel || props.tempZoneChannel));
    const colW = showText ? box.w * 0.27 : 0;
    const car = { x: box.x + colW, y: box.y, w: box.w - 2 * colW, h: box.h };
    // A car from above is about twice as long as wide; the tires stick out
    // either side of the body.
    const cw = Math.min(car.w, car.h * 0.62), ch = Math.min(car.h, cw / 0.62);
    const cx = car.x + car.w / 2, cy = car.y + car.h / 2;
    const tw = cw * 0.24, th = ch * 0.27;
    const left = cx - cw / 2, right = cx + cw / 2 - tw, top = cy - ch / 2 + ch * 0.05, bottom = cy + ch / 2 - th - ch * 0.05;
    const pos = { fl: [left, top], fr: [right, top], rl: [left, bottom], rr: [right, bottom] };

    if (props.body) {
      const gap = tw * 0.18;
      const bx = left + tw + gap, bw = cw - 2 * (tw + gap);
      shapePath(ctx, "rounded", bx, cy - ch / 2, bw, ch, { radius: bw * 0.35 });
      ctx.strokeStyle = color(theme, "grid");
      ctx.lineWidth = Math.max(1, cw * 0.025);
      ctx.stroke();
      // Axles, so the tires read as attached.
      ctx.beginPath();
      for (const y of [top + th / 2, bottom + th / 2]) { ctx.moveTo(left + tw, y); ctx.lineTo(bx, y); ctx.moveTo(bx + bw, y); ctx.lineTo(right, y); }
      ctx.stroke();
    }

    const thr = Math.max(0.01, props.slipThreshold / 100);
    const tempColor = (base) => heat(theme, convert(base, "temperature", props.tempUnit), props);
    for (const c of WHEEL_CORNERS) {
      const k = corners[c];
      const [x, y] = pos[c];
      const r = tw * 0.28;
      const slipping = Number.isFinite(k.slip) && Math.abs(k.slip) >= thr;
      const slipColor = slipping ? color(theme, k.slip > 0 ? props.spinColor : props.lockColor) : null;
      // How far past the threshold, for the strength of the color.
      const strength = slipping ? Math.min(1, 0.45 + (0.55 * (Math.abs(k.slip) - thr)) / thr) : 0;

      shapePath(ctx, "rounded", x, y, tw, th, { radius: r });
      ctx.fillStyle = color(theme, "grid");
      ctx.fill();
      if (fillBy === "temp" && Number.isFinite(k.temp)) {
        ctx.save();
        shapePath(ctx, "rounded", x, y, tw, th, { radius: r });
        ctx.clip();
        if (k.zones) {
          // Left to right across the drawing: outer, middle, inner on a left tire.
          const order = c[1] === "l" ? [2, 1, 0] : [0, 1, 2];
          const sw = tw / 3;
          order.forEach((zi, i) => {
            const v = Number.isFinite(k.zones[zi]) ? k.zones[zi] : k.temp;
            ctx.fillStyle = tempColor(v);
            ctx.fillRect(x + i * sw, y, sw + 0.5, th);
          });
          ctx.fillStyle = "rgba(0,0,0,0.35)";
          for (const i of [1, 2]) ctx.fillRect(x + i * sw - tw * 0.015, y, tw * 0.03, th);
        } else {
          ctx.fillStyle = tempColor(k.temp);
          ctx.fillRect(x, y, tw, th);
        }
        ctx.restore();
        if (slipColor) {
          shapePath(ctx, "rounded", x, y, tw, th, { radius: r });
          ctx.strokeStyle = slipColor;
          ctx.lineWidth = tw * 0.12;
          ctx.stroke();
        }
      } else if (fillBy === "slip" && slipColor) {
        shapePath(ctx, "rounded", x, y, tw, th, { radius: r });
        const a = ctx.globalAlpha;
        ctx.globalAlpha = a * strength;
        ctx.fillStyle = slipColor;
        ctx.fill();
        ctx.globalAlpha = a;
      }

      if (!showText) continue;
      const lines = [];
      if (Number.isFinite(k.temp) && (props.tempChannel || props.tempZoneChannel)) {
        lines.push({ text: `${formatNumber(convert(k.temp, "temperature", props.tempUnit), 0)}°`, color: fillBy === "temp" ? "text" : tempColor(k.temp), big: true });
      }
      if (Number.isFinite(k.pressure) && props.pressureChannel) {
        const p = convert(k.pressure, "pressure", props.pressureUnit);
        const warn = (props.pressureLow > 0 && p < props.pressureLow) || (props.pressureHigh > 0 && p > props.pressureHigh);
        lines.push({ text: `${formatNumber(p, props.pressureDecimals)} ${props.pressureUnit}`, color: warn ? "bad" : "text" });
      }
      if (props.wheelText === "slip" && Number.isFinite(k.slip)) {
        const pct = Math.max(-999, Math.min(999, k.slip * 100));
        lines.push({ text: `${pct > 0.5 ? "+" : ""}${formatNumber(pct, 0)}%`, color: slipColor || "muted" });
      } else if (props.wheelText === "speed" && Number.isFinite(k.speed)) {
        lines.push({ text: `${formatNumber(convert(k.speed, "speed", props.speedUnit), 0)}`, color: slipColor || "muted" });
      }
      if (!lines.length) continue;
      const s = Math.min(th * 0.3, colW * 0.36);
      const sizes = lines.map((l) => (l.big ? s * 1.25 : s));
      const gap = s * 0.45;
      const total = sizes.reduce((a, b) => a + b * CAP, 0) + gap * (lines.length - 1);
      const isLeft = c[1] === "l";
      const tx = isLeft ? x - tw * 0.22 : x + tw + tw * 0.22;
      let ty = y + th / 2 - total / 2;
      lines.forEach((l, i) => {
        ty += sizes[i] * CAP;
        drawText(ctx, theme, l.text, tx, ty, { role: l.big ? "number" : "label", size: sizes[i], color: l.color, align: isLeft ? "right" : "left" });
        ty += gap;
      });
    }
  },
});

function avg(a) {
  const f = a.filter(Number.isFinite);
  return f.length ? f.reduce((x, y) => x + y, 0) / f.length : NaN;
}

/** Cold → ideal → hot: full cold or hot half the ideal window's width outside it. */
function heat(theme, v, props) {
  const lo = props.tempIdealLow, hi = props.tempIdealHigh;
  const band = Math.max(1, (hi - lo) / 2);
  const cold = color(theme, props.coldColor), ideal = color(theme, props.idealColor), hot = color(theme, props.hotColor);
  if (v < lo) return mix(ideal, cold, Math.min(1, (lo - v) / band));
  if (v > hi) return mix(ideal, hot, Math.min(1, (v - hi) / band));
  return ideal;
}

/** Mixes two CSS colors (hex or rgb[a]); falls back to the nearer one for anything else. */
function mix(a, b, t) {
  const pa = rgba(a), pb = rgba(b);
  if (!pa || !pb) return t < 0.5 ? a : b;
  const m = pa.map((v, i) => v + (pb[i] - v) * t);
  return `rgba(${Math.round(m[0])},${Math.round(m[1])},${Math.round(m[2])},${m[3].toFixed(3)})`;
}

function rgba(css) {
  const s = String(css).trim();
  let m = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (m) {
    let hx = m[1];
    if (hx.length <= 4) hx = [...hx].map((ch) => ch + ch).join("");
    const n = (i) => parseInt(hx.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), hx.length === 8 ? n(6) / 255 : 1];
  }
  m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (m) {
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    if (p.length >= 3 && p.slice(0, 3).every(Number.isFinite)) return [p[0], p[1], p[2], Number.isFinite(p[3]) ? p[3] : 1];
  }
  return null;
}
