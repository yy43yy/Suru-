import { randomUUID } from "node:crypto";
import type { NeonQueryFunction } from "@neondatabase/serverless";
import type { GeneratedTrainingPlan } from "./training-plan-generator";
import type { WeeklyTrainingTarget } from "./training-plan-target";
import type { TrainingPlanInput } from "./training-plan-input";
import type { TrainingPaceGuidance, PaceRange } from "./training-plan-paces";
import { summarizeWorkout, type WorkoutSummary } from "./workout-summary";

type Sql = NeonQueryFunction<false, false>;
export const isUuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export type SavedPlanSummary = {
  id: string; name: string; startDate: string; targetDate: string;
  createdAt: string; weekCount: number; workoutCount: number; totalDistanceMeters: number;
};
export type SavedPlanStep = {
  id: string; position: number; label: string | null; role: string | null; effort: string | null;
  durationSeconds: number | null; distanceMeters: number | null; repetitions: number;
  recoverySeconds: number | null; restAfterSeconds: number | null;
  targetPaceSecondsPerKm: number | null; paceRange: PaceRange | null;
};
export type SavedPlanWorkout = {
  id: string; scheduledDate: string; name: string; workoutType: string;
  explanation: string; status: string; isPreferredLongRunDay: boolean;
  steps: SavedPlanStep[]; summary: WorkoutSummary;
};
export type SavedPlanWeek = WeeklyTrainingTarget & { id: string; workouts: SavedPlanWorkout[] };
export type SavedPlanDetail = SavedPlanSummary & {
  input: TrainingPlanInput; paceGuidance: TrainingPaceGuidance;
  planningPolicyVersion: string; weeks: SavedPlanWeek[];
};

export async function findPlanCreation(sql: Sql, creationKey: string) {
  const rows = await sql`SELECT id, name, preview_fingerprint FROM training_plans WHERE creation_key = ${creationKey}::uuid`;
  const row = rows[0];
  return row ? { id: String(row.id), name: String(row.name), preview_fingerprint: String(row.preview_fingerprint) } : null;
}

export async function saveTrainingPlan(sql: Sql, name: string, creationKey: string, fingerprint: string, plan: GeneratedTrainingPlan): Promise<string> {
  const id = randomUUID();
  const weeks = plan.weeklyTargets.map((week) => ({ ...week, id: randomUUID() }));
  const workouts = plan.workouts.map((workout) => ({ ...workout, id: randomUUID() }));
  const steps = workouts.flatMap((workout) => workout.steps.map((step, index) => ({
    ...step, workoutId: workout.id, position: index + 1,
    paceFast: step.paceRange?.fastSecondsPerKm ?? null, paceSlow: step.paceRange?.slowSecondsPerKm ?? null,
  })));
  const scheduled = workouts.map((workout) => {
    const week = weeks.find((entry) => workout.date >= entry.startDate && workout.date <= entry.endDate);
    if (!week) throw new Error("A generated workout is outside the saved plan weeks.");
    return { id: randomUUID(), weekId: week.id, workoutId: workout.id, date: workout.date, preferred: workout.isPreferredLongRunDay };
  });

  await sql.transaction([
    sql`INSERT INTO training_plans (id, creation_key, name, reference_date, start_date, target_date, input_snapshot, pace_guidance, planning_policy_version, preview_fingerprint)
      VALUES (${id}::uuid, ${creationKey}::uuid, ${name}, ${plan.planningWindow.referenceDate}::date,
        ${plan.planningWindow.startDate}::date, ${plan.planningWindow.targetDate}::date,
        ${JSON.stringify(plan.input)}::jsonb, ${JSON.stringify(plan.paceGuidance)}::jsonb, ${plan.planningPolicyVersion}, ${fingerprint})`,
    sql`INSERT INTO training_plan_weeks (id, plan_id, week_number, start_date, end_date, phase, quality_workout_type, run_count, total_distance_meters, explanation)
      SELECT x.id, ${id}::uuid, x."weekNumber", x."startDate", x."endDate", x.phase, x."qualityWorkoutType", x."runCount", x."totalDistanceMeters", x.explanation
      FROM jsonb_to_recordset(${JSON.stringify(weeks)}::jsonb) AS x(id uuid, "weekNumber" integer, "startDate" date, "endDate" date, phase text, "qualityWorkoutType" text, "runCount" integer, "totalDistanceMeters" bigint, explanation text)`,
    sql`INSERT INTO workouts (id, name, workout_type, origin, explanation)
      SELECT x.id, x.name, x."workoutType", 'training_plan', x.explanation
      FROM jsonb_to_recordset(${JSON.stringify(workouts)}::jsonb) AS x(id uuid, name text, "workoutType" text, explanation text)`,
    sql`INSERT INTO workout_steps (workout_id, position, duration_seconds, distance_meters, target_pace_seconds_per_km, repetitions, recovery_seconds, rest_after_seconds, label, step_role, effort, pace_fast_seconds_per_km, pace_slow_seconds_per_km)
      SELECT x."workoutId", x.position, x."durationSeconds", x."distanceMeters", x."targetPaceSecondsPerKm", x.repetitions, x."recoverySeconds", x."restAfterSeconds", x.label, x.role, x.effort, x."paceFast", x."paceSlow"
      FROM jsonb_to_recordset(${JSON.stringify(steps)}::jsonb) AS x("workoutId" uuid, position integer, "durationSeconds" integer, "distanceMeters" integer, "targetPaceSecondsPerKm" integer, repetitions integer, "recoverySeconds" integer, "restAfterSeconds" integer, label text, role text, effort text, "paceFast" integer, "paceSlow" integer)`,
    sql`INSERT INTO planned_workouts (id, plan_week_id, workout_id, scheduled_date, is_preferred_long_run_day)
      SELECT x.id, x."weekId", x."workoutId", x.date, x.preferred
      FROM jsonb_to_recordset(${JSON.stringify(scheduled)}::jsonb) AS x(id uuid, "weekId" uuid, "workoutId" uuid, date date, preferred boolean)`,
  ]);
  return id;
}

export async function listTrainingPlans(sql: Sql): Promise<SavedPlanSummary[]> {
  const rows = await sql`SELECT p.id, p.name, p.start_date::text, p.target_date::text, p.created_at,
    (SELECT COUNT(*) FROM training_plan_weeks w WHERE w.plan_id = p.id) AS week_count,
    (SELECT COALESCE(SUM(w.total_distance_meters), 0) FROM training_plan_weeks w WHERE w.plan_id = p.id) AS distance_meters,
    (SELECT COUNT(*) FROM planned_workouts s JOIN training_plan_weeks w ON w.id = s.plan_week_id WHERE w.plan_id = p.id) AS workout_count
    FROM training_plans p ORDER BY p.created_at DESC, p.id DESC LIMIT 100`;
  return rows.map((row) => ({
    id: row.id, name: row.name, startDate: row.start_date, targetDate: row.target_date,
    createdAt: row.created_at, weekCount: Number(row.week_count), workoutCount: Number(row.workout_count), totalDistanceMeters: Number(row.distance_meters),
  }));
}

export async function loadTrainingPlan(sql: Sql, id: string): Promise<SavedPlanDetail | null> {
  const plans = await sql`SELECT id, name, start_date::text, target_date::text, created_at,
    input_snapshot, pace_guidance, planning_policy_version FROM training_plans WHERE id = ${id}::uuid`;
  const plan = plans[0];
  if (!plan) return null;
  const [weekRows, workoutRows] = await Promise.all([
    sql`SELECT id, week_number, start_date::text, end_date::text, phase, quality_workout_type, run_count, total_distance_meters, explanation
      FROM training_plan_weeks WHERE plan_id = ${id}::uuid ORDER BY week_number`,
    sql`SELECT w.id, w.name, w.workout_type, w.explanation, p.plan_week_id, p.scheduled_date::text, p.status, p.is_preferred_long_run_day,
      jsonb_agg(jsonb_build_object('id', s.id, 'position', s.position, 'label', s.label, 'role', s.step_role, 'effort', s.effort,
        'durationSeconds', s.duration_seconds, 'distanceMeters', s.distance_meters, 'repetitions', s.repetitions,
        'recoverySeconds', s.recovery_seconds, 'restAfterSeconds', s.rest_after_seconds, 'targetPaceSecondsPerKm', s.target_pace_seconds_per_km,
        'paceRange', CASE WHEN s.pace_fast_seconds_per_km IS NULL THEN NULL ELSE jsonb_build_object('fastSecondsPerKm', s.pace_fast_seconds_per_km, 'slowSecondsPerKm', s.pace_slow_seconds_per_km) END)
        ORDER BY s.position) AS steps
      FROM planned_workouts p JOIN training_plan_weeks pw ON pw.id = p.plan_week_id
      JOIN workouts w ON w.id = p.workout_id JOIN workout_steps s ON s.workout_id = w.id
      WHERE pw.plan_id = ${id}::uuid
      GROUP BY w.id, p.id ORDER BY p.scheduled_date`,
  ]);
  const weeks: SavedPlanWeek[] = weekRows.map((row) => ({
    id: row.id, weekNumber: row.week_number, startDate: row.start_date, endDate: row.end_date,
    phase: row.phase, qualityWorkoutType: row.quality_workout_type, runCount: row.run_count,
    totalDistanceMeters: Number(row.total_distance_meters), explanation: row.explanation,
    workouts: workoutRows.filter((workout) => workout.plan_week_id === row.id).map((workout) => ({
      id: workout.id, name: workout.name, workoutType: workout.workout_type, explanation: workout.explanation,
      scheduledDate: workout.scheduled_date, status: workout.status, isPreferredLongRunDay: workout.is_preferred_long_run_day,
      steps: workout.steps, summary: summarizeWorkout(workout.steps),
    })),
  }));
  return {
    id: plan.id, name: plan.name, startDate: String(plan.start_date).slice(0, 10), targetDate: String(plan.target_date).slice(0, 10), createdAt: plan.created_at,
    input: plan.input_snapshot, paceGuidance: plan.pace_guidance, planningPolicyVersion: plan.planning_policy_version,
    weekCount: weeks.length, workoutCount: workoutRows.length,
    totalDistanceMeters: weeks.reduce((sum, week) => sum + week.totalDistanceMeters, 0), weeks,
  };
}
