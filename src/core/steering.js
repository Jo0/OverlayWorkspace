// Which way a steering angle channel counts, for the steering wheel element.
//
// CAN steering angles don't agree on a sign: positive is a left turn on most
// cars (the BRZ included), a right turn on some. When the car also logs
// wheel speeds, the data settles it: the outside wheels turn faster, so in a
// left turn the right front runs faster than the left front.

import { cornerRef } from "./channel-list.js";

/**
 * +1 when a positive angle is a left turn, -1 when it's a right turn, or 0
 * when the session can't tell (no wheel speeds, or too little cornering).
 */
export function steeringSign(session, { channel = "@steering", wheelChannel = "@wheel_speed_{c}" } = {}) {
  if (!session) return 0;
  const steer = session.channel(channel);
  const fl = session.channel(cornerRef(wheelChannel, "fl")), fr = session.channel(cornerRef(wheelChannel, "fr"));
  if (!steer || !fl || !fr) return 0;
  const t0 = Math.max(steer.start, fl.start, fr.start), t1 = Math.min(steer.end, fl.end, fr.end);
  if (!(t1 > t0)) return 0;
  const step = Math.max(0.05, (t1 - t0) / 20000);
  let sum = 0, n = 0;
  for (let t = t0; t <= t1; t += step) {
    const a = steer.at(t), l = fl.at(t), r = fr.at(t);
    // Moving, and turned enough to be a corner rather than straight-line wobble.
    if (!(l > 3 && r > 3) || !(Math.abs(a) > 20)) continue;
    sum += Math.sign(a) * Math.sign(r - l);
    n++;
  }
  if (n < 50 || Math.abs(sum) < n * 0.2) return 0;
  return sum > 0 ? 1 : -1;
}
