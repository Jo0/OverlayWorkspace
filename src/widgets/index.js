// Registers the built-in widgets and shapes. Add your own module here (or
// import it from your fork's entry point). See docs/EXTENDING.md.

import "../render/shapes.js";
import "./basic.js";
import "./timing.js";
import "./gauges.js";
import "./map.js";
import "./trace.js";
import "./wheels.js";
import "./steering.js";
import "./yaw.js";
import "./shift.js";
import "./runs.js";
import "./compare.js";
import "./tach.js";

import { widgets } from "../core/registry.js";

// How the editor presents the built-in widgets: the group they're listed
// under in "Add element", and which settings show up front (the rest sit
// under "More settings"). A widget of your own can set `category` and
// `basic` in its definition; without `basic` all its settings show.
const UI = {
  Timing: {
    laptimer: ["title", "showLast", "showBest", "decimals", "colorByDelta", "panel"],
    delta: ["compare", "label", "showBar", "decimals", "panel"],
    deltas: ["showSession", "showBest", "showTheo", "showBars", "panel"],
    sectors: ["count", "label", "showDelta", "panel"],
    laplist: ["title", "show", "maxRows", "showDelta", "panel"],
    distgraph: ["channel", "unit", "compare", "window", "panel"],
  },
  "Numbers and gauges": {
    readout: ["channel", "unit", "label", "labelPosition", "decimals", "panel"],
    dial: ["channel", "unit", "min", "max", "shapePreset", "label", "needle", "redline", "panel"],
    bar: ["channel", "unit", "min", "max", "orientation", "label", "fill", "panel"],
    tach: ["rpmChannel", "max", "redline", "gearChannel", "speedChannel", "unit"],
    shiftlights: ["channel", "startRpm", "shiftRpm", "showGear", "showRpm", "panel"],
  },
  "Car and driving": {
    trackmap: ["scope", "showDriven", "drivenStyle", "ghost", "rotate", "panel"],
    gcircle: ["max", "trail", "showValue", "sideValues", "panel"],
    steering: ["channel", "style", "valueText", "panel"],
    trace: ["ch1", "label1", "ch2", "label2", "ch3", "label3", "seconds", "panel"],
    balance: ["channel", "range", "showValue", "panel"],
    yaw: ["max", "showTarget", "showValue", "panel"],
    wheels: ["wheelText", "pressureChannel", "tempChannel", "panel"],
  },
  "Text and graphics": {
    text: ["text", "role", "align", "panel"],
    shape: ["shape", "fill"],
    image: ["src", "fit"],
  },
};
export const CATEGORIES = Object.keys(UI);
for (const [category, list] of Object.entries(UI)) {
  for (const [id, basic] of Object.entries(list)) {
    const def = widgets.get(id);
    if (!def) continue;
    def.category ??= category;
    def.basic ??= basic;
  }
}
