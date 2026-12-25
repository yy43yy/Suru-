import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const { outputText } = ts.transpileModule(
  readFileSync(new URL("../app/lib/checkin-readings.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } },
);
const { validateCheckinReadings, checkinReadingsFromRow } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);
const empty = { hrvMs: null, hrvStatus: null, hrvMetric: null, restingHrBpm: null, measurementSource: null };

test("omitted readings stay unknown and are marked as omitted", () => {
  const result = validateCheckinReadings({});
  assert.equal(result.ok, true);
  assert.deepEqual(result.values, empty);
  assert.ok(Object.values(result.provided).every(value => value === false));
});

test("explicit null readings clear values and are marked as provided", () => {
  const result = validateCheckinReadings(empty);
  assert.equal(result.ok, true);
  assert.deepEqual(result.values, empty);
  assert.ok(Object.values(result.provided).every(value => value === true));
});

test("accepts decimal HRV, whole BPM, and normalizes source whitespace", () => {
  const result = validateCheckinReadings({
    hrvMs: 48.5, restingHrBpm: 52, hrvStatus: "balanced", hrvMetric: "rmssd", measurementSource: "  My watch  ",
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.values, {
    hrvMs: 48.5, restingHrBpm: 52, hrvStatus: "balanced", hrvMetric: "rmssd", measurementSource: "My watch",
  });
});

for (const hrvStatus of ["balanced", "unbalanced", "low", "poor"]) {
  test(`accepts reported HRV status ${hrvStatus} without requiring a numeric reading`, () => {
    assert.equal(validateCheckinReadings({ hrvStatus }).ok, true);
  });
}
for (const hrvMetric of ["rmssd", "sdnn"]) {
  test(`accepts ${hrvMetric} as the reported metric`, () => {
    assert.equal(validateCheckinReadings({ hrvMetric }).ok, true);
  });
}
for (const [field, values] of [
  ["hrvMs", [0, -1, NaN, Infinity, -Infinity, "48", true, [], {}]],
  ["restingHrBpm", [0, -1, 52.5, 32768, NaN, Infinity, "52", false, [], {}]],
  ["hrvStatus", ["", "healthy", "BALANCED", 1, [], {}]],
  ["hrvMetric", ["", "unknown", "RMSSD", false, [], {}]],
  ["measurementSource", ["x".repeat(81), 1, true, [], {}]],
]) {
  for (const [index, value] of values.entries()) {
    test(`rejects invalid ${field} case ${index + 1}`, () => {
      const result = validateCheckinReadings({ [field]: value });
      assert.equal(result.ok, false);
      assert.equal(typeof result.error, "string");
    });
  }
}

test("empty source becomes null, while 80 characters remain valid", () => {
  assert.equal(validateCheckinReadings({ measurementSource: "  " }).values.measurementSource, null);
  assert.equal(validateCheckinReadings({ measurementSource: "x".repeat(80) }).ok, true);
});

test("storage limits do not impose a physiological healthy range", () => {
  assert.equal(validateCheckinReadings({ hrvMs: 0.1, restingHrBpm: 1 }).ok, true);
  assert.equal(validateCheckinReadings({ hrvMs: 1000, restingHrBpm: 32767 }).ok, true);
});

test("database numeric strings become JSON numbers", () => {
  assert.deepEqual(checkinReadingsFromRow({
    hrv_ms: "48.5", resting_hr_bpm: "52", hrv_status: "balanced", hrv_metric: "rmssd", measurement_source: "My watch",
  }), { hrvMs: 48.5, restingHrBpm: 52, hrvStatus: "balanced", hrvMetric: "rmssd", measurementSource: "My watch" });
});

test("older rows have explicit null readings", () => {
  assert.deepEqual(checkinReadingsFromRow({}), empty);
});
