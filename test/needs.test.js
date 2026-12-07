// Elements the data has no channel for: what counts as needed, and how the
// renderer leaves them out. Run with: node --test test/*.test.js

import { test } from "node:test";
import assert from "node:assert/strict";
import "../src/widgets/index.js";
import { widgets } from "../src/core/registry.js";
import { Channel, Session } from "../src/core/session.js";
import { hasChannel, lacksData, neededRefs } from "../src/core/needs.js";
import { normalizeTemplate } from "../src/core/template.js";
import { Renderer } from "../src/render/renderer.js";

const chan = (id, role, values = [1, 2, 3]) =>
  new Channel({ id, name: id, role, dimension: "none", unit: "", source: "test" }, Float64Array.from(values.map((_, i) => i)), Float64Array.from(values));

// GPS-only: speed and G, one rear wheel speed, and an RPM column with no values.
const gpsOnly = new Session({
  channels: [chan("speed", "speed"), chan("latacc", "lat_g"), chan("lonacc", "lon_g"), chan("wsrl", "wheel_speed_rl"), chan("rpm", "rpm", [NaN, NaN])],
  laps: [], fragments: [],
});

test("hasChannel: roles, ids, timing values, corner patterns, empty channels", () => {
  assert.ok(hasChannel(gpsOnly, "@speed"));
  assert.ok(hasChannel(gpsOnly, "latacc"));
  assert.ok(hasChannel(gpsOnly, "timing.elapsed"));
  assert.ok(hasChannel(gpsOnly, "@wheel_speed_{c}"), "any corner will do");
  assert.ok(!hasChannel(gpsOnly, "@tire_temp_{c}_{z}"));
  assert.ok(!hasChannel(gpsOnly, "@rpm"), "a column with no values isn't data");
  assert.ok(!hasChannel(gpsOnly, "@coolant_temp"));
  assert.ok(!hasChannel(gpsOnly, ""));
});

test("neededRefs: the widget's needs, else its channel; optional extras don't count", () => {
  const tach = widgets.get("tach");
  assert.deepEqual(neededRefs(tach, tach.defaults.props), ["@rpm"]);
  const readout = widgets.get("readout");
  assert.deepEqual(neededRefs(readout, { channel: "@oil_temp" }), ["@oil_temp"]);
  assert.deepEqual(neededRefs(widgets.get("text"), { text: "hi" }), []);
  assert.deepEqual(neededRefs(widgets.get("trace"), { ch1: "@throttle", ch2: "", ch3: "@brake" }), ["@throttle", "@brake"]);
});

test("lacksData: only with data loaded, and only when none of the needed channels has any", () => {
  const get = (id) => widgets.get(id);
  assert.ok(lacksData(get("tach"), get("tach").defaults.props, gpsOnly), "no RPM: the tach goes");
  assert.ok(!lacksData(get("tach"), get("tach").defaults.props, null), "nothing loaded: keep everything");
  assert.ok(lacksData(get("readout"), { channel: "@oil_temp" }, gpsOnly));
  assert.ok(!lacksData(get("readout"), { channel: "timing.elapsed" }, gpsOnly));
  assert.ok(!lacksData(get("gcircle"), get("gcircle").defaults.props, gpsOnly));
  assert.ok(!lacksData(get("wheels"), get("wheels").defaults.props, gpsOnly), "one wheel speed is enough");
  assert.ok(lacksData(get("balance"), get("balance").defaults.props, gpsOnly), "no steering or yaw: no balance");
  assert.ok(!lacksData(get("laptimer"), get("laptimer").defaults.props, gpsOnly));
});

test("renderer: leaves such elements out, draws them faint in the editor, or keeps them when the template says so", () => {
  const tpl = normalizeTemplate({
    elements: [
      { id: "tach", type: "tach", x: 0, y: 0, w: 100, h: 100 },
        { id: "speed", type: "readout", x: 0, y: 0, w: 100, h: 100, props: { channel: "@speed" } },
    ],
  });
  assert.equal(tpl.hideMissing, true, "on by default");
  const drawn = [];
  const alpha = [];
  const real = { tach: widgets.get("tach").draw, readout: widgets.get("readout").draw };
  widgets.get("tach").draw = (ctx) => { drawn.push("tach"); alpha.push(ctx.globalAlpha); };
  widgets.get("readout").draw = () => drawn.push("speed");
  const ctx = { clearRect() {}, save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, globalAlpha: 1 };
  const frame = { session: gpsOnly };
  try {
    new Renderer().render(ctx, { template: tpl, theme: {}, frame, width: 100, height: 100 });
    assert.deepEqual(drawn, ["speed"]);
    drawn.length = 0;
    new Renderer().render(ctx, { template: tpl, theme: {}, frame, width: 100, height: 100, missing: "dim" });
    assert.deepEqual(drawn, ["tach", "speed"]);
    assert.ok(alpha[0] < 0.5, "faint in the editor");
    drawn.length = 0;
    alpha.length = 0;
    new Renderer().render(ctx, { template: { ...tpl, hideMissing: false }, theme: {}, frame, width: 100, height: 100 });
    assert.deepEqual(drawn, ["tach", "speed"]);
    assert.equal(alpha[0], 1);
  } finally {
    widgets.get("tach").draw = real.tach;
    widgets.get("readout").draw = real.readout;
  }
});

test("stand-ins: drawn only while the element they stand in for is left out", () => {
  const tpl = normalizeTemplate({
    elements: [
      { id: "tach", type: "tach", x: 0, y: 0, w: 100, h: 100 },
      { id: "speed", type: "readout", x: 0, y: 0, w: 100, h: 100, fallbackFor: "tach", props: { channel: "@speed" } },
    ],
  });
  assert.equal(tpl.elements[1].fallbackFor, "tach");
  const drawn = [];
  const real = { tach: widgets.get("tach").draw, readout: widgets.get("readout").draw };
  widgets.get("tach").draw = () => drawn.push("tach");
  widgets.get("readout").draw = () => drawn.push("speed");
  const ctx = { clearRect() {}, save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, globalAlpha: 1 };
  const withRpm = new Session({ channels: [chan("speed", "speed"), chan("rpm", "rpm")], laps: [], fragments: [] });
  const render = (session, extra = {}) => {
    drawn.length = 0;
    new Renderer().render(ctx, { template: { ...tpl, ...extra }, theme: {}, frame: { session }, width: 100, height: 100 });
    return [...drawn];
  };
  try {
    assert.deepEqual(render(gpsOnly), ["speed"], "no RPM: the speed number takes the tach's place");
    assert.deepEqual(render(withRpm), ["tach"]);
    assert.deepEqual(render(null), ["tach"], "nothing loaded: the template as designed");
    assert.deepEqual(render(gpsOnly, { hideMissing: false }), ["tach"]);
    // The editor: an idle stand-in isn't drawn over the element it stands in for, unless selected.
    const dim = (show) => {
      drawn.length = 0;
      new Renderer().render(ctx, { template: tpl, theme: {}, frame: { session: withRpm }, width: 100, height: 100, missing: "dim", show });
      return [...drawn];
    };
    assert.deepEqual(dim(new Set()), ["tach"]);
    assert.deepEqual(dim(new Set(["speed"])), ["tach", "speed"]);
  } finally {
    widgets.get("tach").draw = real.tach;
    widgets.get("readout").draw = real.readout;
  }
});
