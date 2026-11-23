// Yaw model and worked-out channels (src/core/yaw.js) on a synthetic drive.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Channel, Session } from "../src/core/session.js";
import { addYawChannels, fitYawModel, yawAt } from "../src/core/yaw.js";

/**
 * 200 s at 50 Hz weaving through corners. The car follows
 * yaw = 0.03 · v · steering(t − 0.1) / (1 + 0.002 v²), its yaw sensor counts
 * right as positive (as on a BRZ), and for t 100 to 102 s the rear steps out:
 * 15 deg/s more rotation than the steering asks for.
 */
function drive({ lat = true } = {}) {
  const t0 = 1_700_000_000, n = 200 * 50;
  const T = new Float64Array(n), steer = new Float64Array(n), yaw = new Float64Array(n), speed = new Float64Array(n), latG = new Float64Array(n);
  const steerAt = (t) => 120 * Math.sin(t / 1.7) + 40 * Math.sin(t / 0.6);
  for (let i = 0; i < n; i++) {
    const t = i / 50;
    T[i] = t0 + t;
    const v = 14 + 6 * Math.sin(t / 9);
    let r = (0.03 * v * steerAt(t - 0.1)) / (1 + 0.002 * v * v); // left-positive deg/s
    if (t >= 100 && t < 102) r += 15 * Math.sign(r || 1);
    steer[i] = steerAt(t);
    yaw[i] = -r;
    speed[i] = v;
    latG[i] = (v * (r * Math.PI) / 180) / 9.80665; // path follows the rotation
  }
  const ch = (id, role, values, dimension) => new Channel({ id, name: id, role, dimension, unit: "", source: "test" }, T, values);
  return new Session({
    channels: [ch("steering_angle", "steering", steer, "angle"), ch("yaw_rate", "yaw_rate", yaw, "angular_rate"), ch("speed", "speed", speed, "speed"),
      ...(lat ? [ch("lateral_acc", "lat_g", latG, "accel")] : [])],
  });
}

test("the fit finds the car's response, delay and the yaw sensor's sign", () => {
  const m = fitYawModel(drive());
  assert.equal(m.yawSign, -1);
  assert.equal(m.steerSign, 1, "no wheel speeds: positive steering taken as left");
  assert.ok(Math.abs(m.lag - 0.1) < 0.051, `lag ${m.lag}`);
  assert.ok(Math.abs(m.A - 0.03) < 0.003, `A ${m.A}`);
  assert.ok(Math.abs(m.K - 0.002) < 0.0008, `K ${m.K}`);
});

test("balance is about zero normally and positive when the rear steps out", () => {
  const s = drive();
  const m = addYawChannels(s);
  const b = s.channel("@balance");
  let normal = 0, n = 0;
  for (let t = s.start + 10; t < s.start + 90; t += 0.1) { normal += Math.abs(b.at(t)); n++; }
  assert.ok(normal / n < 1.5, `mean |balance| ${normal / n}`);
  const over = b.at(s.start + 101);
  assert.ok(over > 10, `balance while stepping out ${over}`);
  // The target is in the sensor's own sign, so a trace can draw it over @yaw_rate.
  const t = s.start + 50;
  assert.ok(Math.abs(s.channel("@yaw_target").at(t) - s.channel("@yaw_rate").at(t)) < 2);
  assert.ok(Math.abs(yawAt(m, t).slide) < 1, "path follows the rotation: no slide");
  assert.equal(addYawChannels(s), m, "once per session");
  assert.equal(s.channels.filter((c) => c.role === "balance").length, 1);
});

test("without steering there are no worked-out channels; without lateral G, no slide", () => {
  const noSteer = new Session({ channels: drive().channels.filter((c) => c.role !== "steering") });
  assert.equal(addYawChannels(noSteer), null);
  assert.equal(noSteer.channel("@balance"), undefined);
  const noLat = drive({ lat: false });
  addYawChannels(noLat);
  assert.ok(noLat.channel("@balance"));
  assert.equal(noLat.channel("@slide"), undefined);
});
