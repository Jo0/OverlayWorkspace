// The editor's presentation of widgets: every "basic" setting a widget lists
// must exist, and every built-in widget sits in a category for "Add element".
// Run with: node --test test/*.test.js

import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES } from "../src/widgets/index.js";
import { widgets } from "../src/core/registry.js";

test("basic settings name real props, and every widget has a category", () => {
  for (const w of widgets.list()) {
    assert.ok(CATEGORIES.includes(w.category), `${w.id}: category "${w.category}"`);
    const keys = new Set((w.props || []).map((p) => p.key));
    for (const k of w.basic || []) assert.ok(keys.has(k), `${w.id}: basic "${k}" is not one of its props`);
  }
});

test("preset options only set props the widget has", () => {
  for (const w of widgets.list()) {
    for (const p of (w.props || []).filter((x) => x.type === "preset")) {
      for (const o of p.options) for (const k of Object.keys(o.values)) assert.ok(k in w.defaults.props, `${w.id}.${p.key}: ${k}`);
    }
  }
});
