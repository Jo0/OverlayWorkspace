// "Show as": turning a one-channel element into another kind (number, bar,
// dial) while keeping what it shows: channel, unit, label, decimals,
// smoothing, range, and where it sits on the canvas.

/** Element types that show one channel and can stand in for each other. */
export const SHOW_AS = [
  { type: "readout", label: "Number" },
  { type: "bar", label: "Bar" },
  { type: "dial", label: "Dial gauge" },
];

const CARRY = ["channel", "unit", "smoothing", "label", "decimals", "panel"];

/** A usual display range for a channel, by dimension and unit; null when there's no good guess. */
export function guessRange(dim, unit = "") {
  const u = String(unit).toLowerCase();
  switch (dim) {
    case "percent": return [0, 100];
    case "rpm": return u.includes("1000") ? [0, 8] : [0, 8000];
    case "speed": return u.includes("km") || u === "kph" ? [0, 240] : u === "m/s" ? [0, 70] : [0, 150];
    case "temperature": return u.includes("c") ? [40, 130] : [100, 260];
    case "pressure": return u === "bar" ? [0, 7] : u === "kpa" ? [0, 700] : [0, 100];
    case "accel": return u.includes("m/s") ? [-20, 20] : [-2, 2];
    case "angle": return [-180, 180];
    default: return null;
  }
}

/** A round tick step giving about `n` major ticks over the range. */
export function niceStep(span, n = 6) {
  if (!(span > 0)) return 1;
  const raw = span / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 2.25 ? 2 : m < 3.5 ? 2.5 : m < 7.5 ? 5 : 10) * p;
}

/** The largest box of aspect `aw:ah` that fits in `box`, centered in it. */
function fit(box, aw, ah) {
  const k = Math.min(box.w / aw, box.h / ah);
  const w = Math.max(1, Math.round(aw * k)), h = Math.max(1, Math.round(ah * k));
  return { x: Math.round(box.x + (box.w - w) / 2), y: Math.round(box.y + (box.h - h) / 2), w, h };
}

/**
 * The element as `toType`: the target's default props with the shared ones
 * carried over, and a box of the target's usual proportions inside the old
 * one. `def` is the target widget definition; `dim` the channel's dimension
 * (for a range when the old element had none). Returns a new element object;
 * id, name, anchor, style, rotation, opacity, group and flags are kept.
 */
export function convertElement(el, toType, def, dim) {
  if (el.type === toType) return el;
  const props = structuredClone(def.defaults.props);
  for (const k of CARRY) if (el.props[k] !== undefined && k in props) props[k] = el.props[k];

  let range = Number.isFinite(el.props.min) && Number.isFinite(el.props.max) && el.props.max > el.props.min ? [el.props.min, el.props.max] : null;
  range = range || guessRange(dim, props.unit);
  if (range && "min" in props && "max" in props) [props.min, props.max] = range;
  if (toType === "dial" && range) {
    props.majorStep = niceStep(range[1] - range[0]);
    if (props.majorStep < 1) props.decimals = Math.max(props.decimals || 0, 1);
    props.redline = 0;
    props.digits = Math.max(1, String(Math.round(Math.max(Math.abs(range[0]), Math.abs(range[1])))).length);
  }
  if (toType === "readout" && Number.isFinite(el.props.digits)) props.digits = el.props.digits;

  const box = { x: el.x, y: el.y, w: el.w, h: el.h };
  let aw = def.defaults.w, ah = def.defaults.h;
  if (toType === "bar") {
    // Lie the bar along the old box's longer side.
    const horizontal = el.w >= el.h;
    props.orientation = horizontal ? "horizontal" : "vertical";
    [aw, ah] = horizontal ? [Math.max(aw, ah), Math.min(aw, ah)] : [Math.min(aw, ah), Math.max(aw, ah)];
  }
  return { ...el, type: toType, props, ...fit(box, aw, ah) };
}
