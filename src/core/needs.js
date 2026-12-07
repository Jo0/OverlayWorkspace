// Whether the loaded data has what an element shows. One template can then
// serve a GPS-only session and one with the car's CAN data: a tach, a
// temperature or a balance meter with nothing to show is left out of the
// export instead of sitting there as an empty box.

import { VIRTUAL_CHANNELS } from "./frame.js";
import { widgets } from "./registry.js";

const CORNERS = ["fl", "fr", "rl", "rr"];
const ZONES = ["inner", "middle", "outer"];

/** Whether a channel reference has any data: "@role", a channel id, a
 *  timing.* value, or a corner pattern ("@wheel_speed_{c}", any corner). */
export function hasChannel(session, ref) {
  if (!ref) return false;
  if (VIRTUAL_CHANNELS[ref]) return true;
  if (ref.includes("{c}")) return CORNERS.some((c) => hasChannel(session, ref.replaceAll("{c}", c)));
  if (ref.includes("{z}")) return ZONES.some((z) => hasChannel(session, ref.replaceAll("{z}", z)));
  const ch = session && session.channel(ref);
  return !!ch && ch.times.length > 0 && Number.isFinite(ch.stats().min);
}

/**
 * The channels an element can't do without: the widget's `needs` (prop
 * keys), else its "channel" prop when it has one. Empty: it needs none
 * (text, timing, images...). Optional extras (a tach's gear hub) don't count.
 */
export function neededRefs(def, props) {
  if (!def || !props) return [];
  const keys = typeof def.needs === "function" ? def.needs(props)
    : Array.isArray(def.needs) ? def.needs
    : def.props && def.props.some((p) => p.key === "channel") ? ["channel"] : [];
  return keys.map((k) => props[k]).filter((ref) => typeof ref === "string" && ref.trim());
}

/** Ids of the template's elements left out for lack of data (none when the
 *  template keeps them, or nothing is loaded). */
export function leftOutIds(template, session) {
  const out = new Set();
  if (!session || !template || template.hideMissing === false) return out;
  for (const el of template.elements) {
    const def = widgets.get(el.type);
    if (!el.hidden && def && lacksData(def, el.props, session)) out.add(el.id);
  }
  return out;
}

/** A stand-in (`fallbackFor`) whose element is shown, so it isn't. */
export function idleStandIn(el, leftOut) {
  return !!el.fallbackFor && !leftOut.has(el.fallbackFor);
}

/** True when data is loaded and has none of the channels the element needs. */
export function lacksData(def, props, session) {
  if (!session) return false;
  const refs = neededRefs(def, props);
  return refs.length > 0 && !refs.some((ref) => hasChannel(session, ref));
}
