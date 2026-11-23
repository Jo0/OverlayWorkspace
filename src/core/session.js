// The normalized data model every importer produces, whatever the lap timer.
//
// Times are seconds since the Unix epoch (floats), so data from different
// devices and video clocks can be lined up on one timeline.

/** The four corners of a car, for per-wheel and per-tire roles ("wheel_speed_fl"). */
export const CORNERS = [
  { id: "fl", label: "Front left" },
  { id: "fr", label: "Front right" },
  { id: "rl", label: "Rear left" },
  { id: "rr", label: "Rear right" },
];

/** Zones across a tire's tread, for infrared tire temperature sensors
 *  ("tire_temp_fl_inner"). Inner is the side nearer the car's center. */
export const TIRE_ZONES = [
  { id: "inner", label: "inner" },
  { id: "middle", label: "middle" },
  { id: "outer", label: "outer" },
];

/** What a role is about, in the order the channel picker lists them. */
export const ROLE_GROUPS = {
  motion: "Speed and motion",
  position: "Position",
  driver: "Driver inputs",
  engine: "Engine",
  wheels: "Wheels",
  tires: "Tires",
};

/** Well-known channel roles. Templates refer to channels by role ("@speed")
 *  so they work with any importer; importers tag their channels with these. */
export const ROLES = {
  speed: { label: "Speed", dimension: "speed", group: "motion" },
  can_speed: { label: "Speed (car's own)", dimension: "speed", group: "motion" },
  lat_g: { label: "Lateral G", dimension: "accel", group: "motion" },
  lon_g: { label: "Longitudinal G", dimension: "accel", group: "motion" },
  combined_g: { label: "Combined G", dimension: "accel", group: "motion" },
  yaw_rate: { label: "Yaw rate", dimension: "angular_rate", group: "motion" },
  // Worked out from other channels (src/core/yaw.js), not recorded.
  yaw_target: { label: "Yaw rate the steering asks for", dimension: "angular_rate", group: "motion" },
  balance: { label: "Balance (+ oversteer, − understeer)", dimension: "angular_rate", group: "motion" },
  slide: { label: "Slide (rotation beyond the car's path)", dimension: "angular_rate", group: "motion" },
  lean: { label: "Lean angle", dimension: "angle", group: "motion" },
  latitude: { label: "Latitude", dimension: "angle", group: "position" },
  longitude: { label: "Longitude", dimension: "angle", group: "position" },
  altitude: { label: "Altitude", dimension: "distance", group: "position" },
  heading: { label: "Heading", dimension: "angle", group: "position" },
  distance: { label: "Distance", dimension: "distance", group: "position" },
  throttle: { label: "Throttle", dimension: "percent", group: "driver" },
  brake: { label: "Brake", dimension: "percent", group: "driver" },
  brake_pressure: { label: "Brake pressure", dimension: "pressure", group: "driver" },
  steering: { label: "Steering angle", dimension: "angle", group: "driver" },
  gear: { label: "Gear", dimension: "none", group: "driver" },
  rpm: { label: "Engine RPM", dimension: "rpm", group: "engine" },
  coolant_temp: { label: "Coolant temp", dimension: "temperature", group: "engine" },
  oil_temp: { label: "Oil temp", dimension: "temperature", group: "engine" },
};
for (const c of CORNERS) {
  ROLES[`wheel_speed_${c.id}`] = { label: `Wheel speed ${c.label.toLowerCase()}`, dimension: "speed", group: "wheels", corner: c.id };
}
for (const c of CORNERS) {
  ROLES[`tire_pressure_${c.id}`] = { label: `Tire pressure ${c.label.toLowerCase()}`, dimension: "pressure", group: "tires", corner: c.id };
}
for (const c of CORNERS) {
  ROLES[`tire_temp_${c.id}`] = { label: `Tire temp ${c.label.toLowerCase()}`, dimension: "temperature", group: "tires", corner: c.id };
  for (const z of TIRE_ZONES) {
    ROLES[`tire_temp_${c.id}_${z.id}`] = { label: `Tire temp ${c.label.toLowerCase()}, ${z.label}`, dimension: "temperature", group: "tires", corner: c.id, zone: z.id };
  }
}

// Value ranges, worked out once per channel (for the channel picker).
const STATS = new WeakMap();
// Smoothed copies, per channel and width (Channel.smoothed).
const SMOOTHED = new WeakMap();

/**
 * Centered moving average of a piecewise-linear signal: at each sample, the
 * area under the line from t - w/2 to t + w/2 divided by the time covered.
 * Runs of samples (split at gaps longer than maxGap and at missing values)
 * are averaged on their own, with the window cut short at their ends.
 */
export function boxAverage(times, values, w, maxGap = Infinity) {
  const n = times.length, out = new Float64Array(n), half = w / 2;
  let s = 0;
  while (s < n) {
    if (!Number.isFinite(values[s])) { out[s] = NaN; s++; continue; }
    let e = s; // the run is s..e
    while (e + 1 < n && Number.isFinite(values[e + 1]) && times[e + 1] - times[e] <= maxGap) e++;
    // Area under the line from times[s] to each sample.
    const area = new Float64Array(e - s + 1);
    for (let i = s + 1; i <= e; i++) area[i - s] = area[i - s - 1] + ((values[i] + values[i - 1]) / 2) * (times[i] - times[i - 1]);
    // Area from times[s] to x, where x lies in sample j's segment.
    const areaTo = (j, x) => {
      if (j >= e) return area[e - s];
      const dt = times[j + 1] - times[j];
      const a = dt > 0 ? (x - times[j]) / dt : 0;
      const vx = values[j] + a * (values[j + 1] - values[j]);
      return area[j - s] + ((values[j] + vx) / 2) * (x - times[j]);
    };
    let lo = s, hi = s;
    for (let i = s; i <= e; i++) {
      const a = Math.max(times[s], times[i] - half), b = Math.min(times[e], times[i] + half);
      while (lo < e && times[lo + 1] <= a) lo++;
      while (hi < e && times[hi + 1] <= b) hi++;
      out[i] = b > a ? (areaTo(hi, b) - areaTo(lo, a)) / (b - a) : values[i];
    }
    s = e + 1;
  }
  return out;
}

export class Channel {
  /**
   * @param {object} info  { id, name, unit, source, role, dimension }
   * @param {Float64Array} times  ascending
   * @param {Float64Array} values
   */
  constructor(info, times, values) {
    Object.assign(this, info);
    this.times = times;
    this.values = values;
    // Samples further apart than this are treated as a gap (no data between).
    this.maxGap = info.maxGap ?? 2;
  }

  get start() {
    return this.times.length ? this.times[0] : NaN;
  }

  get end() {
    return this.times.length ? this.times[this.times.length - 1] : NaN;
  }

  /** Index of the last sample at or before t, or -1. */
  indexAt(t) {
    const ts = this.times;
    let lo = 0, hi = ts.length - 1;
    if (hi < 0 || t < ts[0]) return -1;
    if (t >= ts[hi]) return hi;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ts[mid] <= t) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  /** Linearly interpolated value at t; NaN outside the data or inside a gap. */
  at(t) {
    const i = this.indexAt(t);
    if (i < 0) return NaN;
    const ts = this.times, vs = this.values;
    if (i === ts.length - 1) return t - ts[i] <= 1e-6 ? vs[i] : NaN;
    const dt = ts[i + 1] - ts[i];
    if (dt > this.maxGap) return NaN;
    const a = dt > 0 ? (t - ts[i]) / dt : 0;
    return vs[i] + a * (vs[i + 1] - vs[i]);
  }

  /** { min, max, constant } over the finite values; worked out once. */
  stats() {
    let st = STATS.get(this);
    if (!st) {
      let min = Infinity, max = -Infinity;
      for (const v of this.values) if (Number.isFinite(v)) { if (v < min) min = v; if (v > max) max = v; }
      st = min <= max ? { min, max, constant: min === max } : { min: NaN, max: NaN, constant: true };
      STATS.set(this, st);
    }
    return st;
  }

  /**
   * This channel averaged over `seconds` centered on each sample: a moving
   * average that calms a jittery sensor (the car's accelerometer) without
   * delaying it, since the whole recording is known. It averages the
   * interpolated line, so uneven sample spacing doesn't skew it, and it
   * never averages across a gap. Worked out once per channel and width.
   */
  smoothed(seconds) {
    const w = Number(seconds);
    if (!(w > 0) || !this.times.length) return this;
    let byWidth = SMOOTHED.get(this);
    if (!byWidth) SMOOTHED.set(this, (byWidth = new Map()));
    let ch = byWidth.get(w);
    if (!ch) {
      ch = new Channel({ ...this }, this.times, boxAverage(this.times, this.values, w, this.maxGap));
      byWidth.set(w, ch);
    }
    return ch;
  }

  /** Value of the sample at or before t, without interpolation (for gears etc). */
  stepAt(t) {
    const i = this.indexAt(t);
    return i < 0 ? NaN : this.values[i];
  }
}

export class Session {
  /**
   * @param {object} o
   * @param {object} o.meta       { title, track, created, source, ... }
   * @param {Channel[]} o.channels
   * @param {object[]} o.laps     [{ number, start, end, fragment }]
   * @param {object[]} o.fragments [{ id, start, end }]
   */
  constructor({ meta = {}, channels = [], laps = [], fragments = [] }) {
    this.meta = meta;
    this.channels = channels;
    this.byId = new Map(channels.map((c) => [c.id, c]));
    this.byRole = new Map();
    for (const c of channels) {
      if (c.role && !this.byRole.has(c.role)) this.byRole.set(c.role, c);
    }
    this.laps = laps
      .map((l) => ({ excluded: false, ...l, duration: l.end - l.start }))
      .sort((a, b) => a.start - b.start);
    this.fragments = fragments.slice().sort((a, b) => a.start - b.start);
    const starts = channels.map((c) => c.start).filter(Number.isFinite);
    const ends = channels.map((c) => c.end).filter(Number.isFinite);
    this.start = starts.length ? Math.min(...starts) : 0;
    this.end = ends.length ? Math.max(...ends) : 0;
  }

  /** Channel by id, or by role when written "@role". */
  channel(ref) {
    if (!ref) return undefined;
    if (ref[0] === "@") return this.byRole.get(ref.slice(1));
    return this.byId.get(ref);
  }

  fragmentAt(t) {
    return this.fragments.find((f) => t >= f.start && t <= f.end);
  }

  lapsInFragment(fragmentId) {
    return this.laps.filter((l) => l.fragment === fragmentId);
  }
}

/**
 * Joins sessions recorded one after another (a session split across files,
 * like RaceChrono's _start / _resume VBO files) into one. Channels with the
 * same id are concatenated; fragments and laps are renumbered in time order.
 */
export function mergeSessions(sessions) {
  const list = sessions.filter(Boolean).sort((a, b) => a.start - b.start);
  if (list.length === 1) return list[0];
  const fragments = [], laps = [], byId = new Map();
  for (const s of list) {
    const remap = new Map();
    for (const f of s.fragments) {
      const id = fragments.length;
      remap.set(f.id, id);
      fragments.push({ ...f, id });
    }
    for (const l of s.laps) laps.push({ number: laps.length + 1, start: l.start, end: l.end, fragment: remap.get(l.fragment) ?? 0 });
    for (const c of s.channels) {
      if (!byId.has(c.id)) byId.set(c.id, { info: c, parts: [] });
      byId.get(c.id).parts.push(c);
    }
  }
  const channels = [...byId.values()].map(({ info, parts }) => {
    const n = parts.reduce((a, c) => a + c.times.length, 0);
    const times = new Float64Array(n), values = new Float64Array(n);
    let o = 0;
    for (const c of parts) { times.set(c.times, o); values.set(c.values, o); o += c.times.length; }
    const { times: _t, values: _v, ...rest } = info;
    return new Channel(rest, times, values);
  });
  const meta = { ...list[0].meta, fileName: list.map((s) => s.meta.fileName).filter(Boolean).join(" + ") };
  const merged = new Session({ meta, channels, laps, fragments });
  merged.gates = list.find((s) => s.gates)?.gates || null;
  return merged;
}
