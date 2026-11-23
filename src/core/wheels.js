// Wheel slip from per-wheel speeds, for the wheels widget.
//
// Slip compares each wheel with the speed the car is actually doing at that
// corner. Three things make raw wheel speeds disagree with GPS without any
// slip, and all three are worked out from the session itself:
//
// - Scale: wheel speeds come from tire size assumptions (a BRZ's read about
//   2.5% under GPS). Each wheel's median ratio to the reference on straights.
// - Cornering: the outside wheels travel a bigger circle. They differ by
//   yaw rate × track width; which sign the yaw channel uses varies by car,
//   so it's read from the data (right minus left speed against yaw rate).
// - Lag: GPS speed trails the car slightly. The shift (0 to 0.4 s) that makes
//   the wheels agree best with the reference is used.
//
// Corners are fl, fr, rl, rr. Speeds are in m/s, yaw rate in deg/s.

import { cornerRef } from "./channel-list.js";

export const WHEEL_CORNERS = ["fl", "fr", "rl", "rr"];
const SIDE = { fl: -1, fr: 1, rl: -1, rr: 1 }; // left -1, right +1

function median(a) {
  if (!a.length) return NaN;
  const s = Float64Array.from(a).sort();
  return s[s.length >> 1];
}

/**
 * Works out scale, yaw sign and lag. Returns
 * { ref, wheels, yaw, scale: { fl.. }, yawSign, lag, samples }, or null
 * when the reference or the wheels are missing.
 */
export function calibrateWheels(session, { refChannel = "@speed", wheelChannel = "@wheel_speed_{c}", yawChannel = "@yaw_rate", trackWidth = 1.52, auto = true } = {}) {
  if (!session) return null;
  const ref = session.channel(refChannel);
  const wheels = {};
  for (const c of WHEEL_CORNERS) wheels[c] = session.channel(cornerRef(wheelChannel, c));
  const yaw = yawChannel ? session.channel(yawChannel) || null : null;
  if (!WHEEL_CORNERS.some((c) => wheels[c])) return null;
  const cal = { ref, wheels, yaw, scale: { fl: 1, fr: 1, rl: 1, rr: 1 }, yawSign: 0, lag: 0, samples: 0 };
  if (!ref || !auto) return cal;

  // Up to ~20000 moments spread over the session.
  const t0 = Math.max(ref.start, session.start), t1 = Math.min(ref.end, session.end);
  const step = Math.max(0.05, (t1 - t0) / 20000);
  const pts = [];
  for (let t = t0; t <= t1; t += step) {
    const v = ref.at(t);
    if (!(v > 5)) continue; // moving: under 5 m/s, ratios are noise
    const w = {};
    for (const c of WHEEL_CORNERS) w[c] = wheels[c] ? wheels[c].at(t) : NaN;
    pts.push({ t, v, w, yaw: yaw ? yaw.at(t) : NaN });
  }
  cal.samples = pts.length;
  if (pts.length < 50) return cal;

  // The reference at each candidate lag, looked up once.
  const LAGS = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4];
  for (const p of pts) p.at = LAGS.map((l) => ref.at(p.t + l));

  // Scale: each wheel against the reference on straights.
  const fitScale = (li) => {
    for (const c of WHEEL_CORNERS) {
      if (!wheels[c]) continue;
      const r = pts.filter((p) => p.at[li] > 8 && !(Math.abs(p.yaw) > 3) && Number.isFinite(p.w[c])).map((p) => p.w[c] / p.at[li]);
      const m = median(r);
      cal.scale[c] = r.length >= 30 && m > 0.7 && m < 1.3 ? m : 1;
    }
  };
  // Lag: the shift that makes each wheel's ratio to the reference steadiest
  // (least spread around its own median), which doesn't depend on scale.
  const fitLag = () => {
    let best = { li: 0, err: Infinity };
    LAGS.forEach((_, li) => {
      let err = 0;
      for (const c of WHEEL_CORNERS) {
        if (!wheels[c]) continue;
        const r = [];
        for (const p of pts) {
          const v = p.at[li];
          if (v > 5 && Number.isFinite(p.w[c])) r.push(p.w[c] / expected(v, c, p.yaw, cal, trackWidth));
        }
        const m = median(r);
        err += median(r.map((x) => Math.abs(x - m)));
      }
      if (err < best.err) best = { li, err };
    });
    return best.li;
  };
  // Yaw sign: do the right wheels run faster when yaw rate is positive?
  const fitYawSign = () => {
    if (!yaw) return 0;
    let sum = 0;
    for (const p of pts) {
      const right = mean([p.w.fr / cal.scale.fr, p.w.rr / cal.scale.rr]), left = mean([p.w.fl / cal.scale.fl, p.w.rl / cal.scale.rl]);
      if (Number.isFinite(right) && Number.isFinite(left) && Number.isFinite(p.yaw)) sum += (right - left) * p.yaw;
    }
    return sum > 0 ? 1 : sum < 0 ? -1 : 0;
  };

  fitScale(0);
  cal.yawSign = fitYawSign();
  const li = fitLag();
  fitScale(li);
  cal.lag = LAGS[li];
  return cal;
}

function mean(a) {
  const f = a.filter(Number.isFinite);
  return f.length ? f.reduce((x, y) => x + y, 0) / f.length : NaN;
}

/** The speed a corner's wheel should read with no slip. */
function expected(v, corner, yawDeg, cal, trackWidth) {
  if (!cal.yawSign || !Number.isFinite(yawDeg)) return v;
  return v + SIDE[corner] * cal.yawSign * ((yawDeg * Math.PI) / 180) * (trackWidth / 2);
}

/**
 * Each corner at time t: { speed (m/s, as the wheel reads it), slip }.
 * slip is a fraction: +0.2 = the wheel turns 20% faster than the car moves
 * there (wheelspin), -1 = locked. Below a walking pace, the difference is
 * divided by `minSpeed` instead, so a launch still shows wheelspin but a
 * stationary car shows none.
 */
export function wheelSlipAt(cal, t, { trackWidth = 1.52, minSpeed = 3 } = {}) {
  const out = {};
  const v = cal && cal.ref ? cal.ref.at(t + cal.lag) : NaN;
  const yaw = cal && cal.yaw ? cal.yaw.at(t) : NaN;
  for (const c of WHEEL_CORNERS) {
    const ch = cal && cal.wheels[c];
    const speed = ch ? ch.at(t) : NaN;
    let slip = NaN;
    if (Number.isFinite(speed) && Number.isFinite(v)) {
      slip = (speed / cal.scale[c] - expected(v, c, yaw, cal, trackWidth)) / Math.max(v, minSpeed);
    }
    out[c] = { speed, slip };
  }
  return out;
}
