// "Show as": converting one-channel elements between number, bar and dial.
// Run with: node --test test/*.test.js

import { test } from "node:test";
import assert from "node:assert/strict";
import "../src/widgets/index.js";
import { widgets } from "../src/core/registry.js";
import { convertElement, guessRange, niceStep } from "../src/core/convert.js";

const readout = {
  id: "s", type: "readout", name: "Speed", x: 100, y: 200, w: 560, h: 300, anchor: "bl", style: { panel: { shape: "pill" } },
  props: { ...widgets.get("readout").defaults.props, channel: "@speed", unit: "km/h", label: "KPH", decimals: 0, tag: "{lap}" },
};

test("number to dial keeps channel, unit, label and id, squares up inside the old box, picks a range", () => {
  const d = convertElement(readout, "dial", widgets.get("dial"), "speed");
  assert.equal(d.type, "dial");
  assert.equal(d.id, "s");
  assert.equal(d.anchor, "bl");
  assert.deepEqual(d.style, readout.style);
  assert.equal(d.props.channel, "@speed");
  assert.equal(d.props.unit, "km/h");
  assert.equal(d.props.label, "KPH");
  assert.equal(d.props.tag, undefined, "number-only props don't come along");
  assert.deepEqual([d.props.min, d.props.max], [0, 240]);
  assert.equal(d.w, d.h);
  assert.equal(d.h, 300);
  assert.equal(d.x, 100 + (560 - 300) / 2);
});

test("a bar lies along the old box's longer side", () => {
  const b = convertElement(readout, "bar", widgets.get("bar"), "speed");
  assert.equal(b.props.orientation, "horizontal");
  assert.ok(b.w > b.h);
  const tall = convertElement({ ...readout, w: 150, h: 600 }, "bar", widgets.get("bar"), "speed");
  assert.equal(tall.props.orientation, "vertical");
});

test("a range carries over between bar and dial", () => {
  const bar = { ...readout, type: "bar", props: { ...widgets.get("bar").defaults.props, channel: "@throttle", min: 0, max: 100, label: "THR" } };
  const d = convertElement(bar, "dial", widgets.get("dial"), "percent");
  assert.deepEqual([d.props.min, d.props.max], [0, 100]);
  assert.equal(d.props.majorStep, 20);
});

test("range guesses and tick steps", () => {
  assert.deepEqual(guessRange("temperature", "°F"), [100, 260]);
  assert.deepEqual(guessRange("temperature", "°C"), [40, 130]);
  assert.deepEqual(guessRange("rpm", "rpm"), [0, 8000]);
  assert.equal(guessRange("none", ""), null);
  assert.equal(niceStep(150), 25);
  assert.equal(niceStep(8000), 1000);
  assert.equal(niceStep(4), 0.5);
});
