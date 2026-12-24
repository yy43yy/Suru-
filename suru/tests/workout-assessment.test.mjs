import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

// Exercise the production rules without a server, API calls, or database.
const source = readFileSync(
  new URL("../app/lib/workout-assessment.ts", import.meta.url), "utf8"
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
});
const { checkAssessmentRequirements, assessCondition } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

const workoutId = "11111111-1111-4111-8111-111111111111";

for (const selectedWorkout of [null, workoutId]) {
  test(`requires a check-in first ${selectedWorkout ? "with" : "without"} a selected workout`, () => {
    const result = checkAssessmentRequirements(false, selectedWorkout);
    assert.equal(result.decision, "checkin_required");
    assert.match(result.explanation, /check-in/i);
  });
}

for (const selectedWorkout of [null, ""]) {
  test(`requires a workout when its ID is ${selectedWorkout === null ? "null" : "empty"}`, () => {
    const result = checkAssessmentRequirements(true, selectedWorkout);
    assert.equal(result.decision, "workout_required");
    assert.match(result.explanation, /choose a workout/i);
  });
}

test("passing prerequisites returns null rather than a keep decision", () => {
  assert.equal(checkAssessmentRequirements(true, workoutId), null);
});

// Pain must take priority even when other signals would trigger adjust or keep.
for (const energy of ["low", "normal", "high"]) {
  for (const fatigue of ["low", "moderate", "high"]) {
    test(`pain takes priority with ${energy} energy and ${fatigue} fatigue`, () => {
      const result = assessCondition({ energy, fatigue, soreness: "pain" });
      assert.equal(result.decision, "rest");
      assert.match(result.explanation, /reported pain/i);
      assert.match(result.explanation, /pause the planned run/i);
    });
  }
}

const adjustmentCases = [
  {
    name: "low energy alone",
    condition: { energy: "low", fatigue: "low", soreness: "none" },
    reasons: ["low energy"],
  },
  {
    name: "high fatigue alone",
    condition: { energy: "normal", fatigue: "high", soreness: "none" },
    reasons: ["high fatigue"],
  },
  {
    name: "significant soreness alone",
    condition: { energy: "high", fatigue: "low", soreness: "significant" },
    reasons: ["significant soreness"],
  },
  {
    name: "low energy and high fatigue",
    condition: { energy: "low", fatigue: "high", soreness: "mild" },
    reasons: ["low energy", "high fatigue"],
  },
  {
    name: "low energy and significant soreness",
    condition: { energy: "low", fatigue: "moderate", soreness: "significant" },
    reasons: ["low energy", "significant soreness"],
  },
  {
    name: "high fatigue and significant soreness",
    condition: { energy: "high", fatigue: "high", soreness: "significant" },
    reasons: ["high fatigue", "significant soreness"],
  },
  {
    name: "all three adjustment concerns",
    condition: { energy: "low", fatigue: "high", soreness: "significant" },
    reasons: ["low energy", "high fatigue", "significant soreness"],
  },
];

for (const scenario of adjustmentCases) {
  test(`adjust explains ${scenario.name}`, () => {
    const result = assessCondition(scenario.condition);
    assert.equal(result.decision, "adjust");
    for (const reason of ["low energy", "high fatigue", "significant soreness"]) {
      assert.equal(
        result.explanation.includes(reason), scenario.reasons.includes(reason),
        `Explanation must accurately reflect whether ${reason} was reported`
      );
    }
    assert.match(result.explanation, /lighter session or rest/i);
  });
}

for (const energy of ["normal", "high"]) {
  for (const fatigue of ["low", "moderate"]) {
    for (const soreness of ["none", "mild"]) {
      test(`keep for ${energy} energy, ${fatigue} fatigue, and ${soreness} soreness`, () => {
        const result = assessCondition({ energy, fatigue, soreness });
        assert.equal(result.decision, "keep");
        assert.equal(
          result.explanation,
          "No adjustment is suggested from the energy, fatigue, and soreness details you entered."
        );
      });
    }
  }
}

test("assessment leaves the original check-in unchanged", () => {
  const condition = Object.freeze({ energy: "low", fatigue: "high", soreness: "significant" });
  const before = { ...condition };
  assessCondition(condition);
  assert.deepEqual(condition, before);
});
