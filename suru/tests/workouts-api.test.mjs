import test from "node:test";
import assert from "node:assert/strict";

const endpoint = "http://localhost:3000/api/workouts";
const objectError = "Request body must contain a valid JSON object.";
const nameError = "Workout name must contain between 1 and 100 characters.";
const stepsError = "A workout must contain at least one step.";
const targetError =
  "Step 1 must have either duration or distance, but not both.";

// This base is never sent unchanged. Every request below has an invalid field
// and must be rejected before the handler reaches its database transaction.
const example = {
  name: "Validation example",
  workoutType: "intervals",
  steps: [{ distanceMeters: 400 }],
};

const invalidCases = [
  { name: "malformed JSON", body: '{"name":', error: objectError },
  { name: "an empty request body", body: "", error: objectError },
  ...[
    ["null", null],
    ["an array", []],
    ["a string", "workout"],
    ["a number", 42],
  ].map(([name, body]) => ({
    name: `${name} instead of an object`,
    body: JSON.stringify(body),
    error: objectError,
  })),
  ...[
    ["a missing name", undefined],
    ["an empty name", ""],
    ["a whitespace-only name", "   "],
    ["a name longer than 100 characters", "a".repeat(101)],
    ["a non-string name", 123],
  ].map(([name, value]) => ({
    name,
    body: JSON.stringify({ ...example, name: value }),
    error: nameError,
  })),
  ...[
    ["a missing workout type", undefined],
    ["an unsupported workout type", "sprint"],
    ["an incorrectly capitalized workout type", "Intervals"],
  ].map(([name, workoutType]) => ({
    name,
    body: JSON.stringify({ ...example, workoutType }),
    error: "Invalid workout type.",
  })),
  ...[
    ["missing steps", undefined],
    ["null steps", null],
    ["steps that are not an array", {}],
    ["an empty steps array", []],
  ].map(([name, steps]) => ({
    name,
    body: JSON.stringify({ ...example, steps }),
    error: stepsError,
  })),
  ...[
    ["a null step", null],
    ["an array instead of a step object", []],
    ["a number instead of a step object", 400],
  ].map(([name, step]) => ({
    name,
    body: JSON.stringify({ ...example, steps: [step] }),
    error: "Step 1 must be an object.",
  })),
  ...[
    ["both time and distance", { durationSeconds: 60, distanceMeters: 400 }],
    ["neither time nor distance", {}],
    ["null time and distance", { durationSeconds: null, distanceMeters: null }],
  ].map(([name, step]) => ({
    name: `a step with ${name}`,
    body: JSON.stringify({ ...example, steps: [step] }),
    error: targetError,
  })),
  {
    name: "an invalid second step after a valid first step",
    body: JSON.stringify({ ...example, steps: [{ durationSeconds: 600 }, {}] }),
    error: "Step 2 must have either duration or distance, but not both.",
  },
];

const numericFields = [
  "durationSeconds",
  "distanceMeters",
  "targetPaceSecondsPerKm",
  "repetitions",
  "recoverySeconds",
  "restAfterSeconds",
];

for (const field of numericFields) {
  for (const [description, value] of [
    ["zero", 0],
    ["a negative number", -1],
    ["a fraction", 1.5],
    ["a numeric string", "60"],
    ["a boolean", true],
    ["a value above PostgreSQL's INTEGER limit", 2147483648],
  ]) {
    // A duration test uses no distance so it reaches numeric validation,
    // rather than failing the separate time-or-distance rule first.
    const step = field === "durationSeconds"
      ? { durationSeconds: value }
      : { distanceMeters: 400, [field]: value };

    invalidCases.push({
      name: `${field} supplied as ${description}`,
      body: JSON.stringify({ ...example, steps: [step] }),
      error: `Step 1: ${field} must be a positive whole number no greater than 2147483647.`,
    });
  }
}

for (const scenario of invalidCases) {
  test(`POST /api/workouts rejects ${scenario.name}`, async () => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: scenario.body,
      signal: AbortSignal.timeout(30_000),
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: scenario.error });
  });
}

for (const id of ["not-a-uuid", "123", "550e8400-e29b-41d4-a716-44665544000z"]) {
  test(`GET /api/workouts/${id} rejects an invalid ID`, async () => {
    const response = await fetch(`${endpoint}/${id}`, {
      signal: AbortSignal.timeout(30_000),
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Invalid workout ID." });
  });
}
