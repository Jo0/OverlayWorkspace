// Basic widgets: number readout, text with tokens, decorative shape, image.

import { widgets } from "../core/registry.js";
import { color } from "../core/theme.js";
import { CAP, drawPanel, drawText, fitSize, measureText, shapePath } from "../render/draw.js";
import { P, TAG_DEFAULTS, drawTag, fillTokens, formatValue, sampleNumber, tagProps } from "./common.js";

widgets.register({
  id: "readout",
  label: "Number readout",
  description: "One channel as a big number with a label: speed, RPM, gear, temperatures, any timing value. The label can sit to the right with a small unit over it, and a colored tag (\"3 LAP\") can lead the card.",
  defaults: {
    w: 560,
    h: 300,
    props: {
      channel: "@speed", unit: "mph", decimals: 0, digits: 3, label: "MPH", suffix: "", align: "center", labelAlign: "same", color: "text", labelColor: "muted", panel: true, labelPosition: "below", smoothing: 0,
      ...TAG_DEFAULTS,
    },
  },
  props: [
    P.channel(),
    P.unit(),
    P.smoothing(),
    P.decimals,
    { key: "digits", label: "Size for digits", type: "number", min: 1, max: 6, step: 1 },
    P.label,
    { key: "labelPosition", label: "Label position", type: "select", options: ["below", "above", "right", "none"] },
    { key: "suffix", label: "Unit text: over a right label, else small under the value's right end", type: "text" },
    P.align,
    { key: "labelAlign", label: "Label align (above or below)", type: "select", options: ["same", "left", "center", "right"] },
    P.color("color", "Value color"),
    P.color("labelColor", "Label color"),
    ...tagProps,
    P.panel,
  ],
  draw(ctx, { w, h, props, theme, frame }) {
    const off = drawTag(ctx, theme, w, h, props, frame);
    if (off) { ctx.translate(off, 0); w -= off; }
    const box = props.panel ? drawPanel(ctx, w, h, theme) : { x: 0, y: 0, w, h };
    const text = formatValue(frame, props.channel, props);
    const sample = frame.dimension(props.channel) === "time"
      ? (props.digits >= 4 ? "00:00" : "0:00") + (props.decimals > 0 ? "." + "0".repeat(props.decimals) : "")
      : sampleNumber(props.digits, props.decimals);
    const hasLabel = props.label && props.labelPosition !== "none";

    if (props.labelPosition === "right") {
      // Value, then a narrow column: the small suffix (unit) over the label,
      // the label sitting on the value's baseline.
      const ls = box.h * 0.36;
      const lines = [props.suffix, hasLabel ? props.label : ""].filter(Boolean);
      const colW = lines.length ? Math.max(...lines.map((l) => measureText(ctx, theme, "label", ls, l))) : 0;
      const gap = colW ? ls * 0.5 : 0;
      const vw = Math.max(1, box.w - colW - gap);
      const size = fitSize(ctx, theme, "number", sample, vw, (box.h / CAP) * 0.82);
      const base = box.y + (box.h + size * CAP) / 2;
      const x = props.align === "left" ? box.x : props.align === "center" ? box.x + vw / 2 : box.x + vw;
      drawText(ctx, theme, text, x, base, { role: "number", size, color: props.color, align: props.align });
      const cx = box.x + box.w - colW;
      if (hasLabel) drawText(ctx, theme, props.label, cx, base, { role: "label", size: ls, color: props.labelColor });
      if (props.suffix) drawText(ctx, theme, props.suffix, cx, base - (hasLabel ? ls * 1.1 : 0), { role: "label", size: hasLabel ? ls * 0.8 : ls, color: props.labelColor });
      return;
    }

    const labelSize = hasLabel ? box.h * 0.2 : 0;
    const gap = hasLabel ? labelSize * 0.35 : 0;
    // A unit line under the value's right end, e.g. "°F" (RaceChrono-like cards).
    const unitSize = props.suffix ? box.h * 0.13 : 0;
    const unitH = unitSize ? unitSize * 1.4 : 0;
    const valueH = box.h - labelSize - gap - unitH;
    const valueTop = props.labelPosition === "above" ? box.y + labelSize + gap : box.y;
    const size = fitSize(ctx, theme, "number", sample, box.w, valueH / CAP);
    const xFor = (a) => (a === "left" ? box.x : a === "right" ? box.x + box.w : box.x + box.w / 2);
    const x = xFor(props.align);
    const base = valueTop + (valueH + size * CAP) / 2;
    drawText(ctx, theme, text, x, base, { role: "number", size, color: props.color, align: props.align });
    if (unitSize) drawText(ctx, theme, props.suffix, box.x + box.w, base + unitH, { role: "label", size: unitSize, color: props.labelColor, align: "right" });
    if (hasLabel) {
      const la = props.labelAlign && props.labelAlign !== "same" ? props.labelAlign : props.align;
      const ly = props.labelPosition === "above" ? box.y + labelSize * CAP : box.y + box.h;
      drawText(ctx, theme, props.label, xFor(la), ly, { role: "label", size: labelSize, color: props.labelColor, align: la });
    }
  },
});

export { fillTokens };

widgets.register({
  id: "text",
  label: "Text",
  description: "Static or templated text. Tokens: {lap} {laps} {totalLaps} {title} {track} {driver} {vehicle} {date} {day} {time} {best} {last} {bestLap} {lastLap} {section} {sections} {value:@speed:mph:0}.",
  defaults: { w: 900, h: 120, props: { text: "LAP {lap}/{laps}", role: "label", color: "text", align: "left", fit: true, panel: false } },
  props: [
    { key: "text", label: "Text (tokens allowed)", type: "text" },
    { key: "role", label: "Font", type: "font" },
    P.color(),
    P.align,
    { key: "fit", label: "Shrink to fit width", type: "bool" },
    P.panel,
  ],
  draw(ctx, { w, h, props, theme, frame }) {
    const box = props.panel ? drawPanel(ctx, w, h, theme) : { x: 0, y: 0, w, h };
    const text = fillTokens(props.text || "", frame);
    let size = box.h / CAP * 0.92;
    if (props.fit) size = fitSize(ctx, theme, props.role, text, box.w, size);
    const x = props.align === "right" ? box.x + box.w : props.align === "center" ? box.x + box.w / 2 : box.x;
    drawText(ctx, theme, text, x, box.y + (box.h + size * CAP) / 2, { role: props.role, size, color: props.color, align: props.align });
  },
});

widgets.register({
  id: "shape",
  label: "Shape",
  description: "A decorative filled shape: backgrounds, stripes, separators.",
  defaults: { w: 600, h: 40, props: { shape: "skew", fill: "accent", stroke: "none", strokeWidth: 0, radius: 24, skew: 20 } },
  props: [
    { key: "shape", label: "Shape", type: "shape" },
    P.color("fill", "Fill"),
    P.color("stroke", "Stroke"),
    { key: "strokeWidth", label: "Stroke width", type: "number", min: 0, max: 100, step: 1 },
    { key: "radius", label: "Corner radius / cut", type: "number", min: 0, max: 1000, step: 1 },
    { key: "skew", label: "Skew (parallelogram)", type: "number", min: -1000, max: 1000, step: 1 },
  ],
  draw(ctx, { w, h, props, theme }) {
    if (!shapePath(ctx, props.shape, 0, 0, w, h, props)) return;
    if (props.fill && props.fill !== "none") {
      ctx.fillStyle = color(theme, props.fill);
      ctx.fill();
    }
    if (props.stroke && props.stroke !== "none" && props.strokeWidth > 0) {
      ctx.lineWidth = props.strokeWidth;
      ctx.strokeStyle = color(theme, props.stroke);
      ctx.stroke();
    }
  },
});

const images = new Map(); // src -> { img, ready: Promise }

function loadImage(src) {
  let entry = images.get(src);
  if (!entry) {
    const img = new Image();
    const ready = new Promise((res) => {
      img.onload = () => res(true);
      img.onerror = () => res(false);
    });
    img.src = src;
    entry = { img, ready };
    images.set(src, entry);
  }
  return entry;
}

widgets.register({
  id: "image",
  label: "Image / logo",
  description: "A picture (logo, sponsor, car number). Pick a file; it's embedded in the template.",
  defaults: { w: 600, h: 300, props: { src: "", fit: "contain" } },
  props: [
    { key: "src", label: "Image", type: "image" },
    { key: "fit", label: "Fit", type: "select", options: ["contain", "cover", "stretch"] },
  ],
  prepare(el) {
    return el.props.src ? loadImage(el.props.src).ready : Promise.resolve(true);
  },
  draw(ctx, { w, h, props }) {
    if (!props.src) return;
    const { img } = loadImage(props.src);
    if (!img.complete || !img.naturalWidth) return;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    if (props.fit === "stretch") return ctx.drawImage(img, 0, 0, w, h);
    const s = props.fit === "cover" ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
    const dw = iw * s, dh = ih * s;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    ctx.restore();
  },
});
