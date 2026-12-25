import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

// Test the production TypeScript function without a server or database.
const source = readFileSync(
  new URL("../app/lib/workout-summary.ts", import.meta.url), "utf8"
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
});
const { summarizeWorkout } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

function step(overrides = {}) {
  return {
    durationSeconds: 600,
    distanceMeters: null,
    repetitions: 1,
    recoverySeconds: null,
    restAfterSeconds: null,
    ...overrides,
  };
}

test("an empty list has zero workload", () => {
  assert.deepEqual(summarizeWorkout([]), {
    stepCount: 0,
    distanceBasedMeters: 0,
    timeBasedSeconds: 0,
    recoverySeconds: 0,
    restAfterSeconds: 0,
  });
});

test("summarizes one time-based run with no optional recovery or rest", () => {
  assert.deepEqual(summarizeWorkout([step({ durationSeconds: 1500 })]), {
    stepCount: 1,
    distanceBasedMeters: 0,
    timeBasedSeconds: 1500,
    recoverySeconds: 0,
    restAfterSeconds: 0,
  });
});

test("does not invent a running duration from distance and target pace", () => {
  const summary = summarizeWorkout([step({
    durationSeconds: null,
    distanceMeters: 5000,
    targetPaceSecondsPerKm: 300,
  })]);

  assert.equal(summary.distanceBasedMeters, 5000);
  assert.equal(summary.timeBasedSeconds, 0);
});

test("six 400 m repetitions have 2400 m and five 90-second recoveries", () => {
  assert.deepEqual(summarizeWorkout([step({
    durationSeconds: null,
    distanceMeters: 400,
    repetitions: 6,
    recoverySeconds: 90,
  })]), {
    stepCount: 1,
    distanceBasedMeters: 2400,
    timeBasedSeconds: 0,
    recoverySeconds: 450,
    restAfterSeconds: 0,
  });
});

test("repeats time-based running and counts recovery only between repetitions", () => {
  const summary = summarizeWorkout([step({
    durationSeconds: 60,
    repetitions: 10,
    recoverySeconds: 30,
  })]);

  assert.equal(summary.timeBasedSeconds, 600);
  assert.equal(summary.recoverySeconds, 270);
});

test("one repetition adds no recovery even when a recovery value is supplied", () => {
  const summary = summarizeWorkout([step({ recoverySeconds: 90 })]);
  assert.equal(summary.recoverySeconds, 0);
});

test("rest after the entire step is counted once and kept separate from recovery", () => {
  const summary = summarizeWorkout([step({
    durationSeconds: null,
    distanceMeters: 400,
    repetitions: 6,
    recoverySeconds: 90,
    restAfterSeconds: 120,
  })]);

  assert.equal(summary.distanceBasedMeters, 2400);
  assert.equal(summary.recoverySeconds, 450);
  assert.equal(summary.restAfterSeconds, 120);
});

test("summarizes warm-up, distance intervals, and cool-down without mixing units", () => {
  assert.deepEqual(summarizeWorkout([
    step({ durationSeconds: 600 }),
    step({
      durationSeconds: null,
      distanceMeters: 400,
      repetitions: 6,
      recoverySeconds: 90,
    }),
    step({ durationSeconds: 600 }),
  ]), {
    stepCount: 3,
    distanceBasedMeters: 2400,
    timeBasedSeconds: 1200,
    recoverySeconds: 450,
    restAfterSeconds: 0,
  });
});

test("separate repeated steps do not add an automatic recovery between steps", () => {
  const summary = summarizeWorkout([
    step({ durationSeconds: 60, repetitions: 2, recoverySeconds: 30 }),
    step({ durationSeconds: 60, repetitions: 2, recoverySeconds: 30 }),
  ]);

  assert.equal(summary.stepCount, 2);
  assert.equal(summary.timeBasedSeconds, 240);
  assert.equal(summary.recoverySeconds, 60);
  assert.equal(summary.restAfterSeconds, 0);
});

test("adds each explicitly entered rest once, including an entered final rest", () => {
  const summary = summarizeWorkout([
    step({ restAfterSeconds: 30 }),
    step({ repetitions: 2, restAfterSeconds: 90 }),
    step({ restAfterSeconds: 45 }),
  ]);

  assert.equal(summary.restAfterSeconds, 165);
});

test("does not modify the input steps or their order", () => {
  const steps = Object.freeze([
    Object.freeze(step({ durationSeconds: 300 })),
    Object.freeze(step({ durationSeconds: null, distanceMeters: 1000 })),
  ]);
  const before = structuredClone(steps);

  summarizeWorkout(steps);

  assert.deepEqual(steps, before);
});

// Individual values here fit PostgreSQL INTEGER, but their products do not fit
// JavaScript's safe-integer range. The result must fail rather than lose precision.
for (const [name, values] of [
  ["distance", { durationSeconds: null, distanceMeters: 2147483647, repetitions: 2147483647 }],
  ["running time", { durationSeconds: 2147483647, repetitions: 2147483647 }],
  ["recovery", { durationSeconds: 1, repetitions: 2147483647, recoverySeconds: 2147483647 }],
]) {
  test(`rejects ${name} multiplication beyond safe integer precision`, () => {
    assert.throws(
      () => summarizeWorkout([step(values)]),
      { name: "RangeError", message: "Workout totals are too large to calculate accurately." }
    );
  });
}

test("rejects an unsafe accumulated total even when each step total is safe", () => {
  const repeatedStep = step({ durationSeconds: 2097152, repetitions: 2147483647 });
  assert.ok(Number.isSafeInteger(repeatedStep.durationSeconds * repeatedStep.repetitions));

  assert.throws(
    () => summarizeWorkout([repeatedStep, repeatedStep, repeatedStep]),
    RangeError
  );
});
