// The channel picker's grouping (src/core/channel-list.js). Synthetic data only.

import { test } from "node:test";
import assert from "node:assert/strict";
import { channelGroups, cornerCoverage, cornerGroups, cornerRef, prettyName, sourceLabel } from "../src/core/channel-list.js";
import { parseRaceChronoV3 } from "../src/importers/racechrono-csv-v3.js";

function canSession() {
  const names = "timestamp,fragment_id,lap_number,elapsed_time,latitude,longitude,satellites,speed,lateral_acc,rpm,speed,lateral_acc,wheel_speed_fl,wheel_speed_fr,wheel_speed_rl,wheel_speed_rr,shock_pos_fl,shock_pos_rr,digital_rear_1";
  const units = "unix time,,,s,deg,deg,sats,m/s,G,rpm,m/s,G,m/s,m/s,m/s,m/s,mm,mm,";
  const src = ",,,,200: gps,200: gps,200: gps,200: gps,calc,100: canbus,100: canbus,100: canbus,100: canbus,100: canbus,100: canbus,100: canbus,100: canbus,100: canbus,100: canbus";
  const rows = Array.from({ length: 10 }, (_, i) => `${1_700_000_000 + i * 0.1},0,,${i * 0.1},${40 + i * 1e-5},${-100 + i * 1e-5},12,${20 + i},${i / 10},${3000 + i},${19 + i},0.${i},${19 + i},${19 + i},${20 + i},${20 + i},${i},${i},0`);
  return parseRaceChronoV3(["This file is created using RaceChrono Pro v10.3.3 ( http://racechrono.com/ ).", "Format,3", "", names, units, src, ...rows].join("\n"));
}

test("labels for sources and column names", () => {
  assert.equal(sourceLabel("200: gps"), "GPS");
  assert.equal(sourceLabel("calc"), "Calculated");
  assert.equal(sourceLabel("100: canbus"), "CAN bus");
  assert.equal(prettyName("wheel_speed_fl"), "Wheel speed FL");
});

test("channels grouped by device; diagnostics, constants and missing roles closed", () => {
  const groups = channelGroups(canSession());
  const g = (id) => groups.find((x) => x.id === id);
  assert.deepEqual(groups.filter((x) => !x.closed).map((x) => x.label), ["GPS", "Calculated", "CAN bus", "Lap timing"]);
  const values = (id) => g(id).entries.map((e) => e.value);
  assert.ok(values("source:GPS").includes("@speed"), "a channel holding a role is picked as the role");
  assert.ok(values("source:CAN bus").includes("@lat_g"), "the car's accelerometer holds @lat_g");
  assert.ok(values("source:Calculated").includes("lateral_acc"), "one without a role is picked by id");
  assert.ok(values("source:CAN bus").includes("@wheel_speed_rl"));
  assert.deepEqual(values("diagnostics"), ["satellites"]);
  assert.deepEqual(values("constant"), ["digital_rear_1"]);
  assert.equal(g("missing").closed, true);
  assert.ok(values("missing").includes("@tire_temp_fl_inner"));
  assert.ok(!values("missing").includes("@wheel_speed_fl"));
  const wheel = g("source:CAN bus").entries.find((e) => e.value === "@wheel_speed_fl");
  assert.equal(wheel.title, "Wheel speed front left");
  assert.equal(wheel.sub, "wheel_speed_fl · m/s");
});

test("per-corner patterns: role patterns with coverage, and patterns from column names", () => {
  const s = canSession();
  assert.equal(cornerRef("@tire_temp_{c}_{z}", "rl", "outer"), "@tire_temp_rl_outer");
  assert.deepEqual(cornerCoverage(s, "@wheel_speed_{c}"), { found: 4, total: 4 });
  assert.deepEqual(cornerCoverage(s, "@tire_temp_{c}_{z}"), { found: 0, total: 12 });
  const groups = cornerGroups(s);
  assert.equal(groups[0].entries.find((e) => e.value === "@wheel_speed_{c}").missing, false);
  assert.equal(groups[0].entries.find((e) => e.value === "@tire_pressure_{c}").missing, true);
  const cols = groups.find((x) => x.id === "corner-columns").entries;
  assert.deepEqual(cols.map((e) => e.value), ["shock_pos_{c}"], "wheel speeds are covered by their role pattern");
  assert.equal(cols[0].sub, "shock_pos_{c} · 2 of 4");
});
