import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

// Run the production TypeScript converter with the existing TypeScript compiler,
// without a browser, database, or an additional test framework.
const source = readFileSync(
  new URL("../app/workouts/new/workout-form-values.ts", import.meta.url),
  "utf8"
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
});
const { readWorkoutSteps } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

function form(entries) {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) {
    data.set(name, String(value));
  }
  return data;
}

test("converts hours, minutes, pace, recovery, and rest into API seconds", () => {
  const data = form({
    "steps.1.duration.hours": 1,
    "steps.1.duration.minutes": 5,
    "steps.1.duration.seconds": 30,
    "steps.1.pace.minutes": 5,
    "steps.1.pace.seconds": 30,
    "steps.1.repetitions": 3,
    "steps.1.recovery.minutes": 1,
    "steps.1.recovery.seconds": 30,
    "steps.1.restAfter.minutes": 2,
    "steps.1.restAfter.seconds": 15,
  });

  assert.deepEqual(readWorkoutSteps(data, [1]), [{
    durationSeconds: 3930,
    distanceMeters: null,
    targetPaceSecondsPerKm: 330,
    repetitions: 3,
    recoverySeconds: 90,
    restAfterSeconds: 135,
  }]);
});

for (const [km, metres] of [[0.4, 400], [5.25, 5250], [0.001, 1], [1.001, 1001]]) {
  test(`converts ${km} km into ${metres} metres`, () => {
    const [step] = readWorkoutSteps(form({ "steps.1.distanceKm": km }), [1]);
    assert.equal(step.distanceMeters, metres);
    assert.equal(step.durationSeconds, null);
  });
}

test("accepts seconds without hours or minutes and keeps empty optional fields null", () => {
  const [step] = readWorkoutSteps(form({ "steps.1.duration.seconds": 45 }), [1]);
  assert.deepEqual(step, {
    durationSeconds: 45,
    distanceMeters: null,
    targetPaceSecondsPerKm: null,
    repetitions: 1,
    recoverySeconds: null,
    restAfterSeconds: null,
  });
});

test("keeps zero seconds within a valid pace and accepts long recovery in minutes", () => {
  const [step] = readWorkoutSteps(form({
    "steps.1.duration.minutes": 10,
    "steps.1.pace.minutes": 5,
    "steps.1.pace.seconds": 0,
    "steps.1.repetitions": 2,
    "steps.1.recovery.minutes": 90,
  }), [1]);
  assert.equal(step.targetPaceSecondsPerKm, 300);
  assert.equal(step.recoverySeconds, 5400);
});

test("treats zero recovery and rest as unspecified", () => {
  const [step] = readWorkoutSteps(form({
    "steps.1.duration.minutes": 10,
    "steps.1.repetitions": 2,
    "steps.1.recovery.minutes": 0,
    "steps.1.restAfter.seconds": 0,
  }), [1]);
  assert.equal(step.recoverySeconds, null);
  assert.equal(step.restAfterSeconds, null);
});

test("does not send recovery for a single repetition", () => {
  const [step] = readWorkoutSteps(form({
    "steps.1.duration.minutes": 10,
    "steps.1.repetitions": 1,
    "steps.1.recovery.seconds": 90,
  }), [1]);
  assert.equal(step.recoverySeconds, null);
});

test("preserves step order and skips removed step IDs", () => {
  const steps = readWorkoutSteps(form({
    "steps.1.duration.minutes": 10,
    "steps.2.distanceKm": 99,
    "steps.3.distanceKm": 0.4,
    "steps.3.repetitions": 6,
  }), [1, 3]);
  assert.equal(steps.length, 2);
  assert.equal(steps[0].durationSeconds, 600);
  assert.equal(steps[1].distanceMeters, 400);
  assert.equal(steps[1].repetitions, 6);
});

const invalidCases = [
  ["a missing duration", {}, /enter a duration/],
  ["a zero duration", { "duration.seconds": 0 }, /positive time/],
  ["negative time", { "duration.minutes": -1 }, /non-negative whole numbers/],
  ["fractional time", { "duration.minutes": 1.5 }, /non-negative whole numbers/],
  ["invalid time text", { "duration.minutes": "abc" }, /non-negative whole numbers/],
  ["60 duration seconds", { "duration.seconds": 60 }, /seconds must be 0–59/],
  ["60 duration minutes", { "duration.minutes": 60 }, /minutes must be 0–59/],
  ["a duration above the database limit", { "duration.hours": 596524 }, /positive time/],
  ["a zero pace", { "duration.minutes": 10, "pace.minutes": 0 }, /target pace.*positive time/],
  ["60 pace seconds", { "duration.minutes": 10, "pace.seconds": 60 }, /seconds must be 0–59/],
  ["60 recovery seconds", { "duration.minutes": 10, repetitions: 2, "recovery.seconds": 60 }, /seconds must be 0–59/],
  ["negative rest", { "duration.minutes": 10, "restAfter.seconds": -1 }, /non-negative whole numbers/],
  ["a zero distance", { distanceKm: 0 }, /positive distance/],
  ["negative distance", { distanceKm: -1 }, /positive distance/],
  ["sub-metre distance precision", { distanceKm: 0.0005 }, /positive distance/],
  ["invalid distance text", { distanceKm: "abc" }, /positive distance/],
  ["distance above the database limit", { distanceKm: 2147483.648 }, /positive distance/],
  ["fractional repetitions", { "duration.minutes": 10, repetitions: 1.5 }, /repetitions/],
];

for (const [name, values, error] of invalidCases) {
  test(`rejects ${name} before sending a request`, () => {
    const entries = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [`steps.1.${key}`, value])
    );
    assert.throws(() => readWorkoutSteps(form(entries), [1]), error);
  });
}
