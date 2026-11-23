// What the channel picker lists: a session's channels grouped by the device
// that recorded them (GPS, calculated, CAN bus...), with the ones an overlay
// rarely wants (GPS quality, link diagnostics, channels that never change)
// and the roles this data doesn't have kept in groups of their own, closed
// by default. Pure (no DOM), so it's testable.

import { CORNERS, ROLES, ROLE_GROUPS, TIRE_ZONES } from "./session.js";
import { VIRTUAL_CHANNELS } from "./frame.js";

/** "200: gps" → "GPS", "calc" → "Calculated", "100: canbus" → "CAN bus". */
export function sourceLabel(source) {
  const s = String(source || "").replace(/^\s*\d+\s*:\s*/, "").trim();
  if (!s) return "Data";
  const known = { gps: "GPS", calc: "Calculated", canbus: "CAN bus", can: "CAN bus", obd: "OBD-II", obdii: "OBD-II", csv: "Data", vbo: "Data", derived: "Worked out from other channels" };
  return known[s.toLowerCase()] || s[0].toUpperCase() + s.slice(1);
}

/** "wheel_speed_fl" → "Wheel speed FL", "lateral_acc" → "Lateral acc". */
export function prettyName(name) {
  const s = String(name || "").replace(/[_]+/g, " ").trim();
  if (!s) return "";
  return (s[0].toUpperCase() + s.slice(1)).replace(/\b(fl|fr|rl|rr)\b/gi, (m) => m.toUpperCase());
}

// GPS fix quality and the BLE bridge's link diagnostics: useful for checking
// a recording, not for an overlay.
const DIAG_NAMES = /^(fix[_\s-]?type|satellites|sats|hdop|vdop|pdop)$|precision|accuracy|update[_\s-]?rate|notify|overflow|rssi|signal[_\s-]?strength|connection[_\s-]?interval|tx[_\s-]?phy|frames[_\s-]?(sent|per)/i;
const DIAG_UNITS = new Set(["dop", "hz", "sats", "dbm"]);

export function isDiagnostic(ch) {
  return DIAG_NAMES.test(ch.name || "") || DIAG_UNITS.has(String(ch.unit || "").toLowerCase());
}

/** The reference a picked channel is written as: its role when it holds one (works with any data), else its id. */
export function channelRef(session, ch) {
  return ch.role && session.byRole.get(ch.role) === ch ? `@${ch.role}` : ch.id;
}

/**
 * Groups for the picker: [{ id, label, closed, entries }], each entry
 * { value, title, sub, role, channel, missing }.
 */
export function channelGroups(session) {
  const groups = [];
  const bySource = new Map();
  const diag = { id: "diagnostics", label: "GPS quality and diagnostics", closed: true, entries: [] };
  const flat = { id: "constant", label: "Never changes in this data", closed: true, entries: [] };
  if (session) {
    for (const ch of session.channels) {
      const value = channelRef(session, ch);
      const role = value[0] === "@" ? ch.role : undefined;
      const entry = {
        value,
        title: role ? ROLES[role]?.label || prettyName(ch.name) : prettyName(ch.name),
        sub: [role ? ch.name : null, ch.unit || null].filter(Boolean).join(" · "),
        role,
        channel: ch,
        source: sourceLabel(ch.source),
      };
      if (isDiagnostic(ch)) { diag.entries.push(entry); continue; }
      if (ch.stats().constant) { flat.entries.push(entry); continue; }
      const key = entry.source;
      if (!bySource.has(key)) {
        const g = { id: `source:${key}`, label: key, closed: false, entries: [] };
        bySource.set(key, g);
        groups.push(g);
      }
      bySource.get(key).entries.push(entry);
    }
  }
  groups.push({
    id: "timing", label: "Lap timing", closed: false,
    entries: Object.entries(VIRTUAL_CHANNELS).map(([id, v]) => ({ value: id, title: v.label, sub: id })),
  });
  if (diag.entries.length) groups.push(diag);
  if (flat.entries.length) groups.push(flat);

  // Roles this data doesn't have: pick one to make a template ready for data
  // that has it (a TPMS or tire temperature sensor, say).
  const order = Object.keys(ROLE_GROUPS);
  const missing = Object.entries(ROLES)
    .filter(([r]) => !session || !session.byRole.has(r))
    .sort(([, a], [, b]) => order.indexOf(a.group) - order.indexOf(b.group))
    .map(([r, def]) => ({ value: `@${r}`, title: def.label, sub: `@${r} · ${ROLE_GROUPS[def.group] || ""}`, role: r, missing: true }));
  if (missing.length) groups.push({ id: "missing", label: "Not in this data (for templates)", closed: true, entries: missing });
  return groups;
}

/** Per-corner channel patterns: "{c}" stands for fl, fr, rl, rr and "{z}" for a tire zone. */
export const CORNER_PATTERNS = [
  { value: "@wheel_speed_{c}", title: "Wheel speeds" },
  { value: "@tire_pressure_{c}", title: "Tire pressures" },
  { value: "@tire_temp_{c}", title: "Tire temperatures (one per tire)" },
  { value: "@tire_temp_{c}_{z}", title: "Tire temperatures (inner, middle, outer)" },
];

/** Expands a per-corner pattern for one corner (and zone). */
export function cornerRef(pattern, corner, zone = "") {
  return String(pattern || "").replaceAll("{c}", corner).replaceAll("{z}", zone);
}

/** How many of a pattern's channels this session has: { found, total }. */
export function cornerCoverage(session, pattern) {
  const zones = String(pattern).includes("{z}") ? TIRE_ZONES.map((z) => z.id) : [""];
  let found = 0, total = 0;
  for (const c of CORNERS) for (const z of zones) {
    total++;
    if (session && session.channel(cornerRef(pattern, c.id, z))) found++;
  }
  return { found, total };
}

/** Groups for a per-corner prop: the role patterns, then patterns made from this data's own column names. */
export function cornerGroups(session) {
  const roles = CORNER_PATTERNS.map((p) => {
    const { found, total } = cornerCoverage(session, p.value);
    return { ...p, sub: `${p.value} · ${found ? `${found} of ${total} in this data` : "not in this data"}`, missing: !found };
  });
  const groups = [{ id: "corner-roles", label: "Per-corner roles", closed: false, entries: roles }];
  if (session) {
    const seen = new Set();
    const cols = [];
    for (const ch of session.channels) {
      if (ch.role && ROLES[ch.role]?.corner) continue; // its role pattern covers it
      const p = ch.id.replace(/(^|[^a-z])(fl|fr|rl|rr)([^a-z]|$)/i, "$1{c}$3");
      if (p === ch.id || seen.has(p)) continue;
      seen.add(p);
      const { found, total } = cornerCoverage(session, p);
      cols.push({ value: p, title: prettyName(p.replace("{c}", "")), sub: `${p} · ${found} of ${total}` });
    }
    if (cols.length) groups.push({ id: "corner-columns", label: "Columns in this data", closed: false, entries: cols });
  }
  return groups;
}
