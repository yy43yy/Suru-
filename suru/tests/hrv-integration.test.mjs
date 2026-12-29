import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { loadHandler } from "./helpers/load-handler.mjs";

const previousEnvironment = {};
before(() => {
  for (const key of ["DATABASE_URL", "OPENAI_API_KEY"]) previousEnvironment[key] = process.env[key];
  process.env.DATABASE_URL = "postgresql://test-only.invalid/never-connected";
  process.env.OPENAI_API_KEY = "test-only-never-used-for-a-network-request";
});
after(() => {
  for (const [key, value] of Object.entries(previousEnvironment)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const date = "2026-12-16";
const workoutId = "11111111-1111-4111-8111-111111111111";
const validBody = { date, energy: "normal", fatigue: "low", soreness: "none", sleepHours: 7.5, workoutId };
const readingColumns = ["hrv_ms", "hrv_status", "hrv_metric", "resting_hr_bpm", "measurement_source"];

// A stateful database boundary: exercise real SQL bindings and returned saved rows.
// No Neon driver or OpenAI SDK is imported by the fail-closed handler loader.
function database({ exists = true, hrvStatus = null, workoutType = "intervals", soreness = "none", selectedWorkoutId = workoutId } = {}) {
  let row = exists ? {
    id: "22222222-2222-4222-8222-222222222222", date, sleep_minutes: 450,
    energy: "normal", fatigue: "low", soreness, workout_id: selectedWorkoutId,
    hrv_ms: 48.5, hrv_status: hrvStatus, hrv_metric: "rmssd", resting_hr_bpm: 52,
    measurement_source: "My watch", created_at: "2026-12-16T00:00:00.000Z",
  } : null;
  const sql = async (strings, ...values) => {
    const query = strings.join("?").replace(/\s+/g, " ").trim();
    if (query.startsWith("INSERT INTO daily_checkins")) {
      if (row) return [];
      row = { id: "22222222-2222-4222-8222-222222222222", date, created_at: "2026-12-16T00:00:00.000Z" };
      const columns = query.match(/INSERT INTO daily_checkins \((.*?)\) VALUES/)[1].split(",").map(value => value.trim());
      columns.forEach((column, index) => { row[column] = values[index]; });
      return [{ ...row }];
    }
    if (query.startsWith("UPDATE daily_checkins")) {
      if (!row) return [];
      for (const column of ["sleep_minutes", "energy", "fatigue", "soreness", "workout_id"]) {
        const offset = (query.slice(0, query.indexOf(`${column} = ?`)).match(/\?/g) ?? []).length;
        row[column] = values[offset];
      }
      for (const column of readingColumns) {
        const index = query.indexOf(`${column} = CASE WHEN ? THEN ?`);
        assert.notEqual(index, -1, `Missing omission-preserving assignment for ${column}`);
        const offset = (query.slice(0, index).match(/\?/g) ?? []).length;
        if (values[offset]) row[column] = values[offset + 1];
      }
      return [{ ...row }];
    }
    if (query.includes("FROM daily_checkins")) return row ? [{ ...row }] : [];
    if (query.includes("FROM training_sessions")) return [{ start_date: "2026-12-09", end_date: "2026-12-15", run_count: "2", total_distance_meters: "10000" }];
    if (query.includes("FROM workouts")) return [{ workout_id: workoutId, name: "Saved session", workout_type: workoutType, step_id: "run", duration_seconds: 1200, distance_meters: null, repetitions: 1, recovery_seconds: null, rest_after_seconds: null }];
    throw new Error(`Unexpected SQL in HRV integration test: ${query}`);
  };
  return { sql };
}

async function save(method, db, fields = {}) {
  const handler = loadHandler("app/api/checkins/route.ts", db.sql)[method];
  const response = await handler(new Request("http://localhost/api/checkins", {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...validBody, ...fields }),
  }));
  assert.equal(response.status, method === "POST" ? 201 : 200);
  return response.json();
}

async function read(route, db) {
  const { GET } = loadHandler(`app/api/${route}/route.ts`, db.sql);
  const response = await GET(new Request(`http://localhost/api/${route}?date=${date}`));
  assert.equal(response.status, 200);
  return response.json();
}

async function chat(db) {
  const calls = [];
  const { POST } = loadHandler("app/api/chat/route.ts", db.sql, {
    createResponse: async options => {
      calls.push(options);
      return { status: "completed", output_text: "Test reply." };
    },
  });
  const response = await POST(new Request("http://localhost/api/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ date, message: "Why?", history: [{ role: "user", content: "Should I do my planned workout?" }, { role: "assistant", content: "An older reply." }] }),
  }));
  assert.equal(response.status, 200);
  return { data: await response.json(), calls };
}

for (const [hrvStatus, easyDecision, intervalsDecision] of [
  [null, "keep", "keep"], ["balanced", "keep", "keep"], ["unbalanced", "keep", "adjust"],
  ["low", "adjust", "adjust"], ["poor", "adjust", "adjust"],
]) {
  for (const [workoutType, decision] of [["easy", easyDecision], ["intervals", intervalsDecision]]) {
    test(`${hrvStatus ?? "unknown"} HRV on ${workoutType} stays consistent across save, update, summary and chat`, async () => {
      const db = database({ exists: false, workoutType });
      const created = await save("POST", db, { hrvStatus });
      assert.equal(created.assessment.decision, decision);
      const fetched = await read("checkins", db);
      assert.equal(fetched.checkin.hrvStatus, hrvStatus);
      const summary = await read("daily-summary", db);
      const updated = await save("PATCH", db, { hrvStatus });
      const { data: reply, calls } = await chat(db);
      for (const assessment of [summary.assessment, updated.assessment, reply.assessment]) assert.deepEqual(assessment, created.assessment);
      assert.equal(calls.length, 1);
      const options = calls[0];
      const payload = JSON.parse(options.input.at(-1).content);
      assert.equal(payload.context.checkin.hrvStatus, hrvStatus);
      assert.deepEqual(payload.context.assessment, created.assessment);
      assert.equal(payload.context.plannedWorkout.workoutType, workoutType);
      assert.equal(options.input[0].content, "Should I do my planned workout?");
      assert.equal(options.max_output_tokens, 700);
      assert.deepEqual(options.reasoning, { effort: "none" });
      assert.equal(options.store, false);
      assert.match(options.instructions, /missing status is unknown, not balanced/);
      assert.match(options.instructions, /without overriding/);
      for (const key of ["hrvMs", "restingHrBpm", "hrvMetric", "measurementSource"]) assert.equal(Object.hasOwn(payload.context.checkin, key), false);
    });
  }
}

test("PATCH preserves an omitted status, and explicitly clearing it removes its assessment effect", async () => {
  const db = database({ hrvStatus: "low" });
  const preserved = await save("PATCH", db);
  assert.equal(preserved.checkin.hrvStatus, "low");
  assert.equal(preserved.assessment.decision, "adjust");
  const cleared = await save("PATCH", db, { hrvStatus: null });
  assert.equal(cleared.checkin.hrvStatus, null);
  assert.equal(cleared.assessment.decision, "keep");
  assert.match(cleared.assessment.explanation, /No HRV status was provided/);
  assert.deepEqual((await read("daily-summary", db)).assessment, cleared.assessment);
  const { data, calls } = await chat(db);
  assert.deepEqual(data.assessment, cleared.assessment);
  assert.equal(JSON.parse(calls[0].input.at(-1).content).context.checkin.hrvStatus, null);
});

test("raw HRV and resting-HR changes do not invent a status or alter the decision", async () => {
  const db = database({ hrvStatus: null });
  const before = await read("daily-summary", db);
  const after = await save("PATCH", db, { hrvMs: 0.1, restingHrBpm: 200 });
  assert.equal(after.checkin.hrvMs, 0.1);
  assert.equal(after.checkin.restingHrBpm, 200);
  assert.equal(after.checkin.hrvStatus, null);
  assert.deepEqual(after.assessment, before.assessment);
});

for (const [soreness, decision] of [["pain", "rest"], ["none", "workout_required"]]) {
  test(`poor HRV without a workout respects ${soreness === "pain" ? "pain priority" : "the workout requirement"}`, async () => {
    const db = database({ hrvStatus: "poor", soreness, selectedWorkoutId: null });
    const summary = await read("daily-summary", db);
    const { data } = await chat(db);
    assert.equal(summary.assessment.decision, decision);
    assert.deepEqual(data.assessment, summary.assessment);
  });
}

test("a missing check-in still allows conversation with explicit missing context", async () => {
  const db = database({ exists: false });
  const summary = await read("daily-summary", db);
  assert.equal(summary.assessment.decision, "checkin_required");
  const { data, calls } = await chat(db);
  assert.equal(data.checkin, null);
  assert.equal(data.reply, "Test reply.");
  assert.equal(calls.length, 1);
  const context = JSON.parse(calls[0].input.at(-1).content).context;
  assert.equal(context.checkin, null);
  assert.equal(context.plannedWorkout, null);
  assert.equal(context.assessment, null);
});
