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
const { checkAssessmentRequirements, assessCondition, assessWorkout } = await import(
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

function plannedWorkout(workoutType = "intervals", overrides = {}) {
  return {
    id: workoutId,
    name: "400 m repeats",
    workoutType,
    summary: {
      stepCount: 3, distanceBasedMeters: 2400, timeBasedSeconds: 1200,
      recoverySeconds: 450, restAfterSeconds: 120,
    },
    ...overrides,
  };
}

const normalCondition = { energy: "normal", fatigue: "low", soreness: "none" };

for (const workout of [null, plannedWorkout()]) {
  test(`workout assessment requires a check-in ${workout ? "with" : "without"} a plan`, () => {
    assert.equal(assessWorkout(null, workout).decision, "checkin_required");
  });
}

test("pain takes priority even without a selected workout", () => {
  const result = assessWorkout({ ...normalCondition, soreness: "pain" }, null);
  assert.equal(result.decision, "rest");
  assert.match(result.explanation, /reported pain/i);
});

for (const type of ["recovery", "easy", "tempo", "intervals", "long_run"]) {
  test(`pain overrides the ${type} plan and other adjustment signals`, () => {
    const result = assessWorkout(
      { energy: "low", fatigue: "high", soreness: "pain" }, plannedWorkout(type)
    );
    assert.equal(result.decision, "rest");
  });

  test(`low energy still prompts review of a ${type} workout`, () => {
    const result = assessWorkout({ ...normalCondition, energy: "low" }, plannedWorkout(type));
    assert.equal(result.decision, "adjust");
    assert.match(result.explanation, /low energy/);
    assert.ok(result.explanation.includes(type.replaceAll("_", " ")));
  });

  test(`a normal condition produces a limited keep result for ${type}`, () => {
    const result = assessWorkout(normalCondition, plannedWorkout(type));
    assert.equal(result.decision, "keep");
    assert.match(result.explanation, /400 m repeats/);
    assert.doesNotMatch(result.explanation, /safe|medically cleared|good condition for/i);
  });
}

test("a check-in without a selected workout requests one", () => {
  assert.equal(assessWorkout(normalCondition, null).decision, "workout_required");
});

test("an empty workout cannot receive a keep result", () => {
  const result = assessWorkout(normalCondition, plannedWorkout("easy", {
    summary: { stepCount: 0, distanceBasedMeters: 0, timeBasedSeconds: 0, recoverySeconds: 0, restAfterSeconds: 0 },
  }));
  assert.equal(result.decision, "workout_required");
  assert.match(result.explanation, /running step/i);
});

for (const type of ["tempo", "intervals", "long_run"]) {
  test(`moderate fatigue prompts extra review of a ${type} session`, () => {
    const result = assessWorkout({ ...normalCondition, fatigue: "moderate" }, plannedWorkout(type));
    assert.equal(result.decision, "adjust");
    assert.match(result.explanation, /moderate fatigue/);
    assert.ok(result.explanation.includes(type.replaceAll("_", " ")));
  });
}

for (const type of ["easy", "recovery"]) {
  test(`moderate fatigue alone does not trigger the demanding-session rule for ${type}`, () => {
    assert.equal(
      assessWorkout({ ...normalCondition, fatigue: "moderate" }, plannedWorkout(type)).decision,
      "keep"
    );
  });
}

test("the contextual explanation retains every reported adjustment concern", () => {
  const result = assessWorkout(
    { energy: "low", fatigue: "high", soreness: "significant" }, plannedWorkout()
  );
  for (const phrase of ["low energy", "high fatigue", "significant soreness"]) {
    assert.ok(result.explanation.includes(phrase));
  }
});

test("mixed running targets stay separate in the explanation", () => {
  const result = assessWorkout(normalCondition, plannedWorkout());
  assert.match(result.explanation, /2\.4 km in distance-based steps/);
  assert.match(result.explanation, /20 min in time-based steps/);
  assert.doesNotMatch(result.explanation, /total duration/i);
});

test("time-only context formats hours, minutes, and seconds without inventing distance", () => {
  const result = assessWorkout(normalCondition, plannedWorkout("easy", {
    summary: { stepCount: 1, distanceBasedMeters: 0, timeBasedSeconds: 3930, recoverySeconds: 0, restAfterSeconds: 0 },
  }));
  assert.match(result.explanation, /1 hr 5 min 30 sec in time-based steps/);
  assert.doesNotMatch(result.explanation, / km /);
});

test("distance-only context does not invent running time", () => {
  const result = assessWorkout(normalCondition, plannedWorkout("easy", {
    summary: { stepCount: 1, distanceBasedMeters: 5000, timeBasedSeconds: 0, recoverySeconds: 0, restAfterSeconds: 0 },
  }));
  assert.match(result.explanation, /5 km in distance-based steps/);
  assert.doesNotMatch(result.explanation, /time-based| min| sec/);
});

test("no universal distance cutoff is inferred without a runner baseline", () => {
  const result = assessWorkout(normalCondition, plannedWorkout("easy", {
    summary: { stepCount: 1, distanceBasedMeters: 50000, timeBasedSeconds: 0, recoverySeconds: 0, restAfterSeconds: 0 },
  }));
  assert.equal(result.decision, "keep");
  assert.match(result.explanation, /50 km in distance-based steps/);
});

test("the combined assessment does not alter the condition or original workout", () => {
  const condition = Object.freeze({ ...normalCondition, fatigue: "moderate" });
  const workout = plannedWorkout();
  Object.freeze(workout.summary);
  Object.freeze(workout);
  const before = structuredClone({ condition, workout });
  assessWorkout(condition, workout);
  assert.deepEqual({ condition, workout }, before);
});


// Product decision table: normal condition, indexed by workout type below.
const hrvWorkoutTypes = ["recovery", "easy", "tempo", "intervals", "long_run"];
const hrvDecisionTable = {
  unknown: ["keep", "keep", "keep", "keep", "keep"],
  balanced: ["keep", "keep", "keep", "keep", "keep"],
  unbalanced: ["keep", "keep", "adjust", "adjust", "adjust"],
  low: ["adjust", "adjust", "adjust", "adjust", "adjust"],
  poor: ["adjust", "adjust", "adjust", "adjust", "adjust"],
};

for (const [status, decisions] of Object.entries(hrvDecisionTable)) {
  for (const [index, type] of hrvWorkoutTypes.entries()) {
    test(`${status} watch HRV with normal condition and ${type} follows the product matrix`, () => {
      const result = assessWorkout({ ...normalCondition, hrvStatus: status === "unknown" ? null : status }, plannedWorkout(type));
      assert.equal(result.decision, decisions[index]);
      if (status === "unknown") {
        assert.match(result.explanation, /No HRV status was provided/);
        assert.doesNotMatch(result.explanation, /reports balanced/);
      } else {
        assert.ok(result.explanation.includes(status));
      }
      assert.doesNotMatch(result.explanation, /medically cleared|guaranteed ready|safe to run/i);
    });
  }
}

for (const type of hrvWorkoutTypes) {
  test(`unbalanced HRV and moderate fatigue together prompt review of ${type}`, () => {
    const result = assessWorkout({ ...normalCondition, fatigue: "moderate", hrvStatus: "unbalanced" }, plannedWorkout(type));
    assert.equal(result.decision, "adjust");
    assert.match(result.explanation, /unbalanced HRV/);
    assert.match(result.explanation, /does not necessarily mean low HRV/);
  });
  for (const [label, fields] of [["low energy", { energy: "low" }], ["high fatigue", { fatigue: "high" }], ["significant soreness", { soreness: "significant" }]]) {
    test(`balanced HRV does not override ${label} before ${type}`, () => {
      const result = assessWorkout({ ...normalCondition, ...fields, hrvStatus: "balanced" }, plannedWorkout(type));
      assert.equal(result.decision, "adjust");
      assert.ok(result.explanation.includes(label));
      assert.match(result.explanation, /does not override/);
    });
  }
}

for (const hrvStatus of [undefined, null, "balanced", "unbalanced", "low", "poor"]) {
  for (const workout of [null, ...hrvWorkoutTypes.map(type => plannedWorkout(type))]) {
    test(`pain remains rest with ${hrvStatus ?? "unknown"} HRV and ${workout?.workoutType ?? "no workout"}`, () => {
      const result = assessWorkout({ ...normalCondition, soreness: "pain", hrvStatus }, workout);
      assert.equal(result.decision, "rest");
      assert.match(result.explanation, /reported pain/i);
    });
  }
  test(`${hrvStatus ?? "unknown"} HRV does not bypass the workout requirement`, () => {
    assert.equal(assessWorkout({ ...normalCondition, hrvStatus }, null).decision, "workout_required");
  });
}

test("poor HRV cannot assess an empty workout", () => {
  assert.equal(assessWorkout({ ...normalCondition, hrvStatus: "poor" }, plannedWorkout("easy", {
    summary: { stepCount: 0, distanceBasedMeters: 0, timeBasedSeconds: 0, recoverySeconds: 0, restAfterSeconds: 0 },
  })).decision, "workout_required");
});

test("raw watch values never supply a missing status or a personal baseline", () => {
  const baseline = assessWorkout({ ...normalCondition, hrvStatus: null }, plannedWorkout());
  const readings = assessWorkout({ ...normalCondition, hrvStatus: null, hrvMs: 0.1, restingHrBpm: 200 }, plannedWorkout());
  assert.deepEqual(readings, baseline);
});

test("HRV assessment leaves saved condition and workout unchanged", () => {
  const condition = Object.freeze({ ...normalCondition, fatigue: "moderate", hrvStatus: "unbalanced" });
  const workout = plannedWorkout("easy");
  Object.freeze(workout.summary);
  Object.freeze(workout);
  const before = structuredClone({ condition, workout });
  assessWorkout(condition, workout);
  assert.deepEqual({ condition, workout }, before);
});
