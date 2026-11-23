// Yaw rate made meaningful: how fast the car rotates compared with how much
// rotation the steering asks for (balance: understeer or oversteer) and with
// how much the car's path is curving (slide).
//
// What the steering asks for is learned from the session itself, so it's
// "what this car usually does", not an ideal car's:
//
//   target = A · v · steering(t − lag) / (1 + K · v²)
//
// A sets the scale (steering ratio and wheelbase together), K the car's
// normal understeer, which grows with speed, and lag how long the car takes
// to answer the wheel. Balance is then zero when the car does what it
// usually does, negative when it rotates less (pushing), positive when more
// (the rear stepping out, countersteer included).
//
// Signs: a yaw rate sensor, a steering angle and lateral G each count left
// or right as positive depending on the car, so each is read from the data.
// Inside this module everything is left-positive.

import { Channel } from "./session.js";
import { steeringSign } from "./steering.js";

const G = 9.80665;
const STEP = 0.02; // 50 Hz
const LAGS = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4];
const KS = Array.from({ length: 41 }, (_, i) => i * 0.0001); // s²/m²
export const MIN_SPEED = 5; // m/s; below this the comparison is noise

/**
 * Fits the model. Returns null when the session lacks steering, yaw rate or
 * speed, or has too little cornering to learn from. Otherwise
 * { steer, yaw, speed, lat, steerSign, yawSign, latSign, A, K, lag, points }.
 */
export function fitYawModel(session) {
  if (!session) return null;
  const steer = session.channel("@steering"), yaw = session.channel("@yaw_rate");
  // GPS speed fits as well as the car's own here, and a CAN speed channel
  // can be coarse or jumpy.
  const speed = session.channel("@speed") || session.channel("@can_speed");
  const lat = session.channel("@lat_g") || null;
  if (!steer || !yaw || !speed) return null;
  const t0 = Math.max(steer.start, yaw.start, speed.start), t1 = Math.min(steer.end, yaw.end, speed.end);
  if (!(t1 - t0 > 10)) return null;

  // Every 0.05 s (more spread out for very long sessions), cornering only.
  const step = Math.max(0.05, (t1 - t0) / 60000);
  const pts = [];
  for (let t = t0 + 0.5; t <= t1; t += step) {
    const v = speed.at(t), r = yaw.at(t);
    if (!(v > 6) || !Number.isFinite(r)) continue;
    const d = LAGS.map((l) => steer.at(t - l));
    if (!d.every(Number.isFinite) || !(Math.abs(d[0]) > 15)) continue;
    pts.push({ v, r, d, a: lat ? lat.at(t) : NaN });
  }
  if (pts.length < 200) return null;

  // Steering: from wheel speeds when there are any, else positive = left (most cars).
  const steerSign = steeringSign(session) || 1;
  // Yaw and lateral G: whichever way agrees with the steering.
  const corr = (f) => pts.reduce((s, p) => s + Math.sign(f(p)) * Math.sign(p.d[0] * steerSign), 0);
  const yawSign = corr((p) => p.r) >= 0 ? 1 : -1;
  const latSign = lat ? (corr((p) => p.a) >= 0 ? 1 : -1) : 1;

  let best = null;
  LAGS.forEach((lag, li) => {
    for (const K of KS) {
      // Least squares for A at this K and lag: r ≈ A · x.
      let sxy = 0, sxx = 0, syy = 0;
      for (const p of pts) {
        const x = (p.v * p.d[li] * steerSign) / (1 + K * p.v * p.v), y = p.r * yawSign;
        sxy += x * y; sxx += x * x; syy += y * y;
      }
      const A = sxy / sxx, sse = syy - A * sxy;
      if (A > 0 && (!best || sse < best.sse)) best = { A, K, lag, sse };
    }
  });
  if (!best) return null;
  return { steer, yaw, speed, lat, steerSign, yawSign, latSign, A: best.A, K: best.K, lag: best.lag, points: pts.length };
}

/** Left-positive values at time t: { v, yaw, target, path, balance, slide } (deg/s; NaN where unknown). */
export function yawAt(m, t) {
  const v = m.speed.at(t);
  const yaw = m.yaw.at(t) * m.yawSign;
  const d = m.steer.at(t - m.lag) * m.steerSign;
  const target = (m.A * v * d) / (1 + m.K * v * v);
  // How fast the path is turning: lateral acceleration ÷ speed.
  const path = m.lat ? ((m.lat.at(t) * m.latSign * G) / Math.max(v, 1)) * (180 / Math.PI) : NaN;
  const moving = v > MIN_SPEED;
  // Which way the car is cornering: its path when that's clear (so countersteer
  // still counts as oversteer), else the rotation and the steering together.
  const turn = Math.abs(path) > 3 ? Math.sign(path) : Math.sign(yaw + target) || 1;
  return {
    v, yaw, target, path,
    balance: moving ? (yaw - target) * turn : NaN,
    slide: moving && Number.isFinite(path) ? (yaw - path) * turn : NaN,
  };
}

/**
 * Adds the worked-out channels (yaw_target, balance, slide) to a session
 * that has what they need, once. yaw_target is in the yaw sensor's own sign,
 * so a trace can draw it over @yaw_rate; balance and slide are signed by
 * effect (+ oversteer, − understeer) and work whichever way the car turns.
 * The fitted model is kept as session.yawModel. Returns the model or null.
 */
export function addYawChannels(session) {
  if (!session || session.yawModel !== undefined) return session && session.yawModel;
  const m = fitYawModel(session);
  session.yawModel = m;
  if (!m) return null;
  const t0 = Math.max(m.steer.start, m.yaw.start, m.speed.start), t1 = Math.min(m.steer.end, m.yaw.end, m.speed.end);
  const n = Math.floor((t1 - t0) / STEP) + 1;
  const T = new Float64Array(n), target = new Float64Array(n), balance = new Float64Array(n), slide = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = t0 + i * STEP;
    const y = yawAt(m, t);
    T[i] = t;
    target[i] = y.target * m.yawSign;
    balance[i] = y.balance;
    slide[i] = y.slide;
  }
  const add = (id, values) => {
    if (session.byRole.has(id) || session.byId.has(id)) return;
    const ch = new Channel({ id, name: id, role: id, dimension: "angular_rate", unit: "deg/s", source: "derived", maxGap: 0.5 }, T, values);
    session.channels.push(ch);
    session.byId.set(id, ch);
    session.byRole.set(id, ch);
  };
  add("yaw_target", target);
  add("balance", balance);
  if (m.lat) add("slide", slide);
  return m;
}
