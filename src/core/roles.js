// Guessing a channel's role (see ROLES in session.js) from its column name,
// for importers whose formats don't say. First match wins; importers should
// give each role to one channel only (the first that claims it).

/** Engine/driver inputs as loggers name them (RaceChrono CAN columns, OBD, AiM...). */
export const ENGINE_ROLE_PATTERNS = [
  [/(^|[_\s])(engine[_\s]?)?rpm\b|engine[_\s]?speed/i, "rpm"],
  [/throttle|accelerator|pedal[_\s]?pos|\btps\b/i, "throttle"],
  // Before "brake": a pressure isn't a pedal position.
  [/brake[_\s-]?press/i, "brake_pressure"],
  [/brake/i, "brake"],
  [/steer/i, "steering"],
  [/yaw/i, "yaw_rate"],
  [/(^|[_\s])gear/i, "gear"],
  [/coolant|water[_\s]?temp|\bect\b/i, "coolant_temp"],
  [/oil[_\s]?temp/i, "oil_temp"],
  // The car's own speed (CAN/OBD), as opposed to GPS speed.
  [/^(vehicle|car|can|obd|ecu)[_\s-]?speed$|^vss$/i, "can_speed"],
];

/** Position, motion and G as GPS loggers name them (VBO, CSV exports). */
export const GPS_ROLE_PATTERNS = [
  // G first: "long accel g" must not read as longitude.
  [/lat(eral)?[_\s-]?acc|(lat|lateral)[_\s-]+g$|^g[_\s-]?lat/i, "lat_g"],
  [/lon(g|gitudinal)?[_\s-]?acc|(lon|long|longitudinal)[_\s-]+g$|^g[_\s-]?lon/i, "lon_g"],
  [/combined[_\s-]?(acc|g)/i, "combined_g"],
  // Position: the whole name (after units are stripped), so "latacc" or
  // "lateral" never count. Axis names (Accel X) aren't guessed: they depend
  // on how the device was mounted.
  [/^(lat|latitude|gps[_\s-]?lat(itude)?)$/i, "latitude"],
  [/^(long|lon|lng|longitude|gps[_\s-]?lon(g|gitude)?)$/i, "longitude"],
  [/^(velocity|speed|gps[_\s-]?speed|ground[_\s-]?speed|vel)(\s+(kmh|kph|mph|ms|knots?))?$/i, "speed"],
  [/^(heading|course|bearing|direction)$/i, "heading"],
  [/^(height|altitude|alt|elevation)$/i, "altitude"],
  [/^(distance|dist|odometer|distance[_\s-]?traveled)$/i, "distance"],
  [/lean/i, "lean"],
];

// A corner written as its own token: "wheel_speed_fl", "FL tire temp",
// "Tyre Temp Front Left", "tpms-lf".
const tok = (s) => new RegExp(`(^|[^a-z])(${s})([^a-z]|$)`, "i");
const CORNER_PATTERNS = [
  ["fl", [tok("fl|lf"), /front[_\s-]?left|left[_\s-]?front/i]],
  ["fr", [tok("fr|rf"), /front[_\s-]?right|right[_\s-]?front/i]],
  ["rl", [tok("rl|lr"), /rear[_\s-]?left|left[_\s-]?rear/i]],
  ["rr", [tok("rr"), /rear[_\s-]?right|right[_\s-]?rear/i]],
];
const ZONE_PATTERNS = [
  ["inner", /inner|inside|(^|[^a-z])in([^a-z]|$)/i],
  ["middle", /middle|mid|cent(er|re)/i],
  ["outer", /outer|outside|(^|[^a-z])out([^a-z]|$)/i],
];

/** The corner ("fl", "fr", "rl", "rr") a column name is about, or undefined. */
export function cornerOf(name) {
  for (const [c, res] of CORNER_PATTERNS) if (res.some((re) => re.test(name))) return c;
  return undefined;
}

/**
 * The per-corner role a column name suggests: { role } for wheel speeds,
 * tire pressures and tire temperatures (with inner/middle/outer zones for
 * infrared sensors), { role: undefined } for something else about one corner
 * (a brake temperature, a shock position) so it isn't mistaken for a
 * whole-car role like "brake", or null when the name names no corner.
 */
export function guessCornerRole(name) {
  const n = String(name || "");
  const c = cornerOf(n);
  if (!c) return null;
  const tire = /tire|tyre/i.test(n);
  if (/tpms/i.test(n) || (tire && /press|psi/i.test(n))) return { role: `tire_pressure_${c}` };
  if ((tire && /temp/i.test(n)) || /pyro|ir[_\s-]?temp/i.test(n)) {
    const z = ZONE_PATTERNS.find(([, re]) => re.test(n.replace(/front|rear|left|right/gi, "")));
    return { role: z ? `tire_temp_${c}_${z[0]}` : `tire_temp_${c}` };
  }
  if (/wheel|wss/i.test(n) && !/temp|press/i.test(n)) return { role: `wheel_speed_${c}` };
  return { role: undefined };
}

/** The role a column name suggests, or undefined. Names like "Speed (MPH)" work: units in brackets are ignored. */
export function guessRole(name) {
  const n = String(name || "").replace(/\s*[([].*$/, "").trim();
  const corner = guessCornerRole(n);
  if (corner) return corner.role;
  for (const [re, role] of [...GPS_ROLE_PATTERNS, ...ENGINE_ROLE_PATTERNS]) if (re.test(n)) return role;
  return undefined;
}
