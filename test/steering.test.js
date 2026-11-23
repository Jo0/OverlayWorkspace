// Steering direction from wheel speeds (src/core/steering.js) and the angle text.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Channel, Session } from "../src/core/session.js";
import { steeringSign } from "../src/core/steering.js";

/** 60 s weaving left and right; `positiveLeft` sets which way the angle counts. */
function drive(positiveLeft, { wheels = true } = {}) {
  const t0 = 1_700_000_000, n = 60 * 50;
  const T = new Float64Array(n), steer = new Float64Array(n), fl = new Float64Array(n), fr = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / 50;
    T[i] = t0 + t;
    const left = 90 * Math.sin(t / 2); // degrees, left positive
    steer[i] = positiveLeft ? left : -left;
    fl[i] = 15 - left * 0.01; // the outside (right) wheel turns faster in a left turn
    fr[i] = 15 + left * 0.01;
  }
  const ch = (id, role, values, dimension) => new Channel({ id, name: id, role, dimension, unit: "", source: "test" }, T, values);
  return new Session({
    channels: [ch("steering_angle", "steering", steer, "angle"),
      ...(wheels ? [ch("wheel_speed_fl", "wheel_speed_fl", fl, "speed"), ch("wheel_speed_fr", "wheel_speed_fr", fr, "speed")] : [])],
  });
}

test("steering sign comes from which front wheel runs faster", () => {
  assert.equal(steeringSign(drive(true)), 1);
  assert.equal(steeringSign(drive(false)), -1);
  assert.equal(steeringSign(drive(true, { wheels: false })), 0);
  assert.equal(steeringSign(null), 0);
});

test("angle text says which way", async () => {
  const { angleText } = await import("../src/widgets/steering.js");
  assert.equal(angleText(90), "90° L");
  assert.equal(angleText(-12.46, 1), "12.5° R");
  assert.equal(angleText(0.2), "0°");
  assert.equal(angleText(NaN), "--");
});
