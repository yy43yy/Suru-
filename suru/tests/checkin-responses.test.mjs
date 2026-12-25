import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve, extname } from "node:path";
import ts from "typescript";

const appRoot = fileURLToPath(new URL("../", import.meta.url));
let previousDatabaseUrl;

before(() => {
  previousDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://test-only.invalid/never-connected";
});

after(() => {
  if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = previousDatabaseUrl;
});

// Execute the real handlers and local helpers with a fake database boundary.
// Unrecognized imports fail closed so these tests cannot connect to Neon.
function loadHandler(relativePath, sql) {
  const cache = new Map();

  function load(filename) {
    if (cache.has(filename)) return cache.get(filename).exports;
    const loadedModule = { exports: {} };
    cache.set(filename, loadedModule);
    const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });

    function localRequire(specifier) {
      if (specifier === "@neondatabase/serverless") return { neon: () => sql };
      if (specifier === "next/server") return { connection: async () => {} };
      if (specifier.startsWith("@/") || specifier.startsWith(".")) {
        const target = specifier.startsWith("@/")
          ? resolve(appRoot, specifier.slice(2))
          : resolve(dirname(filename), specifier);
        return load(extname(target) ? target : `${target}.ts`);
      }
      throw new Error(`Unexpected dependency in isolated handler test: ${specifier}`);
    }

    new Function("exports", "require", "module", outputText)(loadedModule.exports, localRequire, loadedModule);
    return loadedModule.exports;
  }

  return load(resolve(appRoot, relativePath));
}

const workoutA = "11111111-1111-4111-8111-111111111111";
const workoutB = "22222222-2222-4222-8222-222222222222";
const requestBody = {
  date: "2026-12-16", sleepHours: 7.5,
  energy: "normal", fatigue: "low", soreness: "none", workoutId: workoutA,
};
const expectedSummary = {
  stepCount: 3, distanceBasedMeters: 2400, timeBasedSeconds: 1200,
  recoverySeconds: 450, restAfterSeconds: 120,
};

function fakeDatabase({
  savedWorkoutId = workoutA, found = true, saved = true,
  fatigue = "high", soreness = "none", workoutType = "intervals",
  readings = {},
} = {}) {
  const calls = [];
  const row = {
    id: "33333333-3333-4333-8333-333333333333", date: "2026-12-16",
    sleep_minutes: 450, energy: "normal", fatigue, soreness,
    workout_id: savedWorkoutId, created_at: "2026-12-16T00:00:00.000Z",
    ...readings,
  };
  const steps = [
    { step_id: "warmup", duration_seconds: 600, distance_meters: null, repetitions: 1, recovery_seconds: null, rest_after_seconds: null },
    { step_id: "intervals", duration_seconds: null, distance_meters: 400, repetitions: 6, recovery_seconds: 90, rest_after_seconds: 120 },
    { step_id: "cooldown", duration_seconds: 600, distance_meters: null, repetitions: 1, recovery_seconds: null, rest_after_seconds: null },
  ];

  const sql = async (strings, ...values) => {
    const query = strings.join("?").replace(/\s+/g, " ").trim();
    calls.push({ query, values });
    if (/^(INSERT INTO|UPDATE) daily_checkins\b/.test(query)) return saved ? [row] : [];
    if (query.includes("FROM daily_checkins")) return saved ? [row] : [];
    if (query.includes("FROM training_sessions")) {
      return [{ start_date: "2026-12-09", end_date: "2026-12-15", run_count: "2", total_distance_meters: "10000" }];
    }
    if (query.includes("FROM workouts")) {
      return found ? steps.map(step => ({
        workout_id: savedWorkoutId, name: "400 m repeats", workout_type: workoutType, ...step,
      })) : [];
    }
    throw new Error(`Unexpected SQL in isolated handler test: ${query}`);
  };

  return { sql, calls };
}

async function save(method, database, overrides = {}) {
  const handler = loadHandler("app/api/checkins/route.ts", database.sql)[method];
  return handler(new Request("http://localhost/api/checkins", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...requestBody, ...overrides }),
  }));
}

const readingValues = { hrvMs: 48.5, hrvStatus: "balanced", hrvMetric: "rmssd", restingHrBpm: 52, measurementSource: "My watch" };
const readingColumns = {
  hrvMs: "hrv_ms", hrvStatus: "hrv_status", hrvMetric: "hrv_metric",
  restingHrBpm: "resting_hr_bpm", measurementSource: "measurement_source",
};
const storedReadings = Object.fromEntries(Object.entries(readingColumns).map(([key, column]) => [column, readingValues[key]]));
const nullReadings = Object.fromEntries(Object.keys(readingValues).map(key => [key, null]));

for (const route of ["checkins", "daily-summary"]) {
  test(`GET ${route} returns saved readings with consistent JSON names`, async () => {
    const database = fakeDatabase({ readings: storedReadings });
    const { GET } = loadHandler(`app/api/${route}/route.ts`, database.sql);
    const response = await GET(new Request(`http://localhost/api/${route}?date=2026-12-16`));
    assert.equal(response.status, 200);
    const data = await response.json();
    for (const [key, value] of Object.entries(readingValues)) assert.equal(data.checkin[key], value);
    const select = database.calls.find(call => call.query.includes("FROM daily_checkins"));
    for (const column of Object.values(readingColumns)) assert.ok(select.query.includes(column));
  });
}

for (const method of ["POST", "PATCH"]) {
  test(`${method} returns saved readings rather than echoing submitted values`, async () => {
    const database = fakeDatabase({ readings: storedReadings });
    const response = await save(method, database, { ...readingValues, hrvMs: 60, measurementSource: "  Other watch  " });
    assert.equal(response.status, method === "POST" ? 201 : 200);
    const data = await response.json();
    for (const [key, value] of Object.entries(readingValues)) assert.equal(data.checkin[key], value);
    const write = database.calls[0];
    const submitted = { ...readingValues, hrvMs: 60, measurementSource: "Other watch" };
    if (method === "POST") {
      const columns = write.query.match(/INSERT INTO daily_checkins \((.*?)\) VALUES/)[1].split(",").map(column => column.trim());
      for (const [key, column] of Object.entries(readingColumns)) {
        assert.equal(write.values[columns.indexOf(column)], submitted[key]);
      }
    } else {
      for (const [key, column] of Object.entries(readingColumns)) {
        const prefix = write.query.slice(0, write.query.indexOf(`${column} = CASE WHEN`));
        const offset = (prefix.match(/\?/g) ?? []).length;
        assert.deepEqual(write.values.slice(offset, offset + 2), [true, submitted[key]]);
      }
    }
  });

  test(`${method} serializes missing readings as explicit null and keeps the same assessment`, async () => {
    const without = await (await save(method, fakeDatabase())).json();
    const withReadings = await (await save(method, fakeDatabase({ readings: storedReadings }), readingValues)).json();
    for (const key of Object.keys(nullReadings)) assert.equal(without.checkin[key], null);
    assert.deepEqual(without.assessment, withReadings.assessment);
  });
}

for (const [label, fields, provided] of [["omitted", {}, false], ["explicitly cleared", nullReadings, true]]) {
  test(`PATCH sends preservation flags for ${label} readings`, async () => {
    const database = fakeDatabase();
    const response = await save("PATCH", database, fields);
    assert.equal(response.status, 200);
    const { query, values } = database.calls[0];
    for (const column of Object.values(readingColumns)) {
      const offset = (query.slice(0, query.indexOf(`${column} = CASE WHEN`)).match(/\?/g) ?? []).length;
      assert.deepEqual(values.slice(offset, offset + 2), [provided, null]);
      assert.ok(query.includes(`ELSE ${column} END`));
    }
  });
}

for (const method of ["POST", "PATCH"]) {
  test(`${method} returns saved condition, assessment, and calculated workout context`, async () => {
    const database = fakeDatabase();
    const response = await save(method, database);
    const data = await response.json();

    assert.equal(response.status, method === "POST" ? 201 : 200);
    assert.deepEqual(Object.keys(data).sort(), ["assessment", "checkin", "plannedWorkout"]);
    assert.equal(data.checkin.fatigue, "high");
    assert.equal(data.assessment.decision, "adjust");
    assert.match(data.assessment.explanation, /high fatigue/i);
    assert.deepEqual(data.plannedWorkout, {
      id: workoutA, name: "400 m repeats", workoutType: "intervals", summary: expectedSummary,
    });
    assert.deepEqual(database.calls.at(-1).values, [workoutA]);
  });

  test(`${method} returns null context without querying workouts when selection is cleared`, async () => {
    const database = fakeDatabase({ savedWorkoutId: null });
    const response = await save(method, database, { workoutId: null });
    const data = await response.json();

    assert.equal(response.status, method === "POST" ? 201 : 200);
    assert.equal(data.checkin.workoutId, null);
    assert.equal(data.plannedWorkout, null);
    assert.equal(data.assessment.decision, "workout_required");
    assert.equal(database.calls.length, 1);
  });

  test(`${method} requires a workout when the referenced workout is no longer available`, async () => {
    const database = fakeDatabase({ found: false });
    const response = await save(method, database);
    const data = await response.json();

    assert.equal(response.status, method === "POST" ? 201 : 200);
    assert.equal(data.plannedWorkout, null);
    assert.equal(data.assessment.decision, "workout_required");
  });

  test(`${method} loads context using the returned row's workout ID`, async () => {
    const database = fakeDatabase({ savedWorkoutId: workoutB });
    const response = await save(method, database);
    const data = await response.json();

    assert.equal(response.status, method === "POST" ? 201 : 200);
    assert.equal(data.checkin.workoutId, workoutB);
    assert.equal(data.plannedWorkout.id, workoutB);
    assert.deepEqual(database.calls.at(-1).values, [workoutB]);
  });

  test(`${method} preserves its missing-row response and skips the context lookup`, async () => {
    const database = fakeDatabase({ saved: false });
    const response = await save(method, database);

    assert.equal(response.status, method === "POST" ? 409 : 404);
    assert.deepEqual(await response.json(), {
      error: method === "POST"
        ? "A check-in already exists for this date."
        : "No check-in exists for this date.",
    });
    assert.equal(database.calls.length, 1);
  });
}

test("daily-summary, POST, and PATCH return matching workout context and assessment", async () => {
  const database = fakeDatabase();
  const { GET } = loadHandler("app/api/daily-summary/route.ts", database.sql);
  const response = await GET(new Request("http://localhost/api/daily-summary?date=2026-12-16"));
  assert.equal(response.status, 200);
  const summary = await response.json();

  for (const method of ["POST", "PATCH"]) {
    const savedResponse = await save(method, fakeDatabase());
    const saved = await savedResponse.json();
    assert.deepEqual(saved.plannedWorkout, summary.plannedWorkout);
    assert.deepEqual(saved.assessment, summary.assessment);
  }
});

for (const method of ["POST", "PATCH"]) {
  for (const [workoutType, decision] of [
    ["easy", "keep"], ["recovery", "keep"],
    ["tempo", "adjust"], ["intervals", "adjust"], ["long_run", "adjust"],
  ]) {
    test(`${method} and daily-summary apply the same moderate-fatigue rule to ${workoutType}`, async () => {
      const options = { fatigue: "moderate", workoutType };
      const response = await save(method, fakeDatabase(options));
      const saved = await response.json();
      assert.equal(response.status, method === "POST" ? 201 : 200);
      assert.equal(saved.assessment.decision, decision);
      assert.match(saved.assessment.explanation, /400 m repeats/);
      const { GET } = loadHandler("app/api/daily-summary/route.ts", fakeDatabase(options).sql);
      const summaryResponse = await GET(new Request("http://localhost/api/daily-summary?date=2026-12-16"));
      assert.equal(summaryResponse.status, 200);
      const summary = await summaryResponse.json();
      assert.deepEqual(saved.assessment, summary.assessment);
    });
  }

  test(`${method} does not hide a pain warning behind a missing workout selection`, async () => {
    const database = fakeDatabase({ savedWorkoutId: null, soreness: "pain" });
    const response = await save(method, database, { workoutId: null });
    const data = await response.json();
    assert.equal(data.assessment.decision, "rest");
    assert.equal(data.plannedWorkout, null);
    assert.equal(database.calls.length, 1);
  });
}
