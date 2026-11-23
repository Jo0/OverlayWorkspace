// Wheel slip calibration (src/core/wheels.js) on a synthetic drive.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Channel, Session } from "../src/core/session.js";
import { calibrateWheels, wheelSlipAt } from "../src/core/wheels.js";

/**
 * 120 s at 50 Hz: speed weaving between 7 and 23 m/s (up to 0.4 G), turning left and
 * right. Wheels read 3% low, the yaw channel's sign is reversed (as on a
 * BRZ), GPS speed lags 0.2 s, and the right rear spins 30% for t 60 to 61 s.
 */
function drive() {
  const t0 = 1_700_000_000, n = 120 * 50, track = 1.52;
  const T = new Float64Array(n), gps = new Float64Array(n), yawCh = new Float64Array(n);
  const W = { fl: new Float64Array(n), fr: new Float64Array(n), rl: new Float64Array(n), rr: new Float64Array(n) };
  const speed = (t) => 15 + 8 * Math.sin(t / 2);
  for (let i = 0; i < n; i++) {
    const t = i / 50;
    T[i] = t0 + t;
    const v = speed(t);
    const yawRad = 0.6 * Math.sin(t / 3) * (i % 400 < 200 ? 1 : 0.2); // straights and corners
    gps[i] = speed(t - 0.2);
    yawCh[i] = -(yawRad * 180) / Math.PI;
    const side = { fl: -1, fr: 1, rl: -1, rr: 1 };
    for (const c in W) W[c][i] = 0.97 * (v + side[c] * yawRad * track / 2) * (c === "rr" && t >= 60 && t < 61 ? 1.3 : 1);
  }
  const ch = (id, role, values, dimension) => new Channel({ id, name: id, role, dimension, unit: "", source: "test" }, T, values);
  return new Session({
    channels: [ch("speed", "speed", gps, "speed"), ch("yaw_rate", "yaw_rate", yawCh, "angular_rate"),
      ...Object.entries(W).map(([c, v]) => ch(`wheel_speed_${c}`, `wheel_speed_${c}`, v, "speed"))],
  });
}

test("calibration finds wheel scale, the yaw channel's sign and GPS lag", () => {
  const s = drive();
  const cal = calibrateWheels(s);
  for (const c of ["fl", "fr", "rl"]) assert.ok(Math.abs(cal.scale[c] - 0.97) < 0.005, `${c} ${cal.scale[c]}`);
  assert.equal(cal.yawSign, -1);
  assert.equal(cal.lag, 0.2);
});

test("slip is about zero through corners and shows a spinning wheel", () => {
  const s = drive();
  const cal = calibrateWheels(s);
  let worst = 0;
  for (let t = s.start + 1; t < s.start + 59; t += 0.13) for (const w of Object.values(wheelSlipAt(cal, t))) worst = Math.max(worst, Math.abs(w.slip));
  assert.ok(worst < 0.02, `no-slip noise ${worst}`);
  const spin = wheelSlipAt(cal, s.start + 60.5);
  assert.ok(Math.abs(spin.rr.slip - 0.3) < 0.02, `rr ${spin.rr.slip}`);
  assert.ok(Math.abs(spin.rl.slip) < 0.02);
});

test("without a yaw channel or data, no crash: no compensation, or null", () => {
  const s = drive();
  const cal = calibrateWheels(s, { yawChannel: "" });
  assert.equal(cal.yawSign, 0);
  assert.equal(calibrateWheels(s, { wheelChannel: "@tire_temp_{c}" }), null);
  assert.equal(calibrateWheels(null), null);
});
