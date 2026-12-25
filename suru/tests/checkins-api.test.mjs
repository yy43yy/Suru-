import test from "node:test";
import assert from "node:assert/strict";

const endpoint = "http://localhost:3000/api/checkins";
const dateError = "Provide a valid date in YYYY-MM-DD format.";
const sleepError = "Sleep hours must be between 0 and 24.";
const conditionError = "Invalid energy, fatigue, or soreness value.";

// Every request below is invalid and must be rejected before any database query.
const example = {
  date: "2026-12-15",
  sleepHours: 7.5,
  energy: "normal",
  fatigue: "moderate",
  soreness: "mild",
};

const invalidCases = [
  ...[
    ["zero HRV", { hrvMs: 0 }, "HRV must be a positive number in milliseconds or null."],
    ["text HRV", { hrvMs: "48" }, "HRV must be a positive number in milliseconds or null."],
    ["negative HRV", { hrvMs: -1 }, "HRV must be a positive number in milliseconds or null."],
    ["unknown HRV status", { hrvStatus: "healthy" }, "HRV status must be balanced, unbalanced, low, poor, or null."],
    ["unknown HRV method", { hrvMetric: "unknown" }, "HRV method must be rmssd, sdnn, or null."],
    ["zero resting heart rate", { restingHrBpm: 0 }, "Resting heart rate must be a whole number between 1 and 32767 BPM or null."],
    ["fractional resting heart rate", { restingHrBpm: 52.5 }, "Resting heart rate must be a whole number between 1 and 32767 BPM or null."],
    ["text resting heart rate", { restingHrBpm: "52" }, "Resting heart rate must be a whole number between 1 and 32767 BPM or null."],
    ["resting heart rate beyond storage capacity", { restingHrBpm: 32768 }, "Resting heart rate must be a whole number between 1 and 32767 BPM or null."],
    ["overlong source", { measurementSource: "x".repeat(81) }, "Reading source must be text of up to 80 characters or null."],
    ["non-text source", { measurementSource: 123 }, "Reading source must be text of up to 80 characters or null."],
  ].map(([name, fields, error]) => ({ name: `rejects ${name}`, body: JSON.stringify({ ...example, ...fields }), error })),
  {
    name: "rejects malformed JSON",
    body: '{"date":',
    error: "Request body must contain valid JSON.",
  },
  {
    name: "rejects an empty request body",
    body: "",
    error: "Request body must contain valid JSON.",
  },
  ...[
    ["null", null],
    ["an array", []],
    ["a string", "check-in"],
  ].map(([name, body]) => ({
    name: `rejects ${name} instead of an object`,
    body: JSON.stringify(body),
    error: "Request body must contain a valid JSON object.",
  })),
  ...[
    ["a missing date", undefined],
    ["a non-string date", 20261215],
    ["an incorrect date format", "15-12-2026"],
    ["an impossible calendar date", "2026-02-30"],
    ["February 29 in a non-leap year", "2026-02-29"],
    ["year zero", "0000-01-01"],
  ].map(([name, date]) => ({
    name: `rejects ${name}`,
    body: JSON.stringify({ ...example, date }),
    error: dateError,
  })),
  ...[
    ["negative sleep hours", -0.1],
    ["sleep above 24 hours", 24.1],
    ["sleep hours supplied as a string", "8"],
    ["sleep hours supplied as a boolean", false],
  ].map(([name, sleepHours]) => ({
    name: `rejects ${name}`,
    body: JSON.stringify({ ...example, sleepHours }),
    error: sleepError,
  })),
  ...[
    ["an invalid energy value", { energy: "excellent" }],
    ["an invalid fatigue value", { fatigue: "normal" }],
    ["an invalid soreness value", { soreness: "low" }],
    ["missing energy", { energy: undefined }],
    ["missing fatigue", { fatigue: undefined }],
    ["missing soreness", { soreness: undefined }],
  ].map(([name, fields]) => ({
    name: `rejects ${name}`,
    body: JSON.stringify({ ...example, ...fields }),
    error: conditionError,
  })),
  ...[
    ["an empty workout ID", ""],
    ["a malformed workout ID", "not-a-uuid"],
    ["a numeric workout ID", 123],
    ["a boolean workout ID", false],
    ["an array workout ID", []],
    ["an object workout ID", {}],
  ].map(([name, workoutId]) => ({
    name: `rejects ${name}`,
    body: JSON.stringify({ ...example, workoutId }),
    error: "Workout ID must be a valid UUID or null.",
  })),
];

for (const method of ["POST", "PATCH"]) {
  for (const scenario of invalidCases) {
    test(`${method} /api/checkins ${scenario.name}`, async () => {
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: scenario.body,
        signal: AbortSignal.timeout(30_000),
      });

      assert.equal(response.status, 400);
      assert.deepEqual(await response.json(), { error: scenario.error });
    });
  }
}

for (const query of ["", "?date=", "?date=2026-02-30", "?date=0000-01-01"]) {
  test(`GET /api/checkins${query} rejects an invalid or missing date`, async () => {
    const response = await fetch(`${endpoint}${query}`, {
      signal: AbortSignal.timeout(30_000),
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: dateError });
  });
}
