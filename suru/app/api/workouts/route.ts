import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";
import { randomUUID } from "node:crypto";
import { isUuid } from "@/app/lib/training-plan-store";


// THIS CONTAINS DETAILED WORKOUT
type WorkoutStepInput = {
  durationSeconds?: number | null;
  distanceMeters?: number | null;
  targetPaceSecondsPerKm?: number | null;
  repetitions?: number | null;
  recoverySeconds?: number | null;
  restAfterSeconds?: number | null;
};

// THIS IS A FULL WORKOUT LOOKS LIKE
type WorkoutInput = {
  name: string;
  workoutType: string;
  steps: WorkoutStepInput[];
};

function validateWorkout(body: unknown): string | null {
    if (
      body === null ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return "Request body must contain a valid JSON object.";
    }
  
    const workout = body as Record<string, unknown>;
  
    if (
      typeof workout.name !== "string" ||
      workout.name.trim().length === 0 ||
      workout.name.trim().length > 100
    ) {
      return "Workout name must contain between 1 and 100 characters.";
    }
  
    const allowedTypes = [
      "recovery",
      "easy",
      "tempo",
      "intervals",
      "long_run",
    ];
  
    if (
      typeof workout.workoutType !== "string" ||
      !allowedTypes.includes(workout.workoutType)
    ) {
      return "Invalid workout type.";
    }
  
    if (
      !Array.isArray(workout.steps) ||
      workout.steps.length === 0
    ) {
      return "A workout must contain at least one step.";
    }
    
    for (const [index, step] of workout.steps.entries()) {
      const label = `Step ${index + 1}`;
    
      if (
        step === null ||
        typeof step !== "object" ||
        Array.isArray(step)
      ) {
        return `${label} must be an object.`;
      }
    
      const {
        durationSeconds,
        distanceMeters,
        targetPaceSecondsPerKm,
        repetitions,
        recoverySeconds,
        restAfterSeconds,
      } = step;
    
      const hasDuration = durationSeconds != null;
      const hasDistance = distanceMeters != null;
    
      if (hasDuration === hasDistance) {
        return `${label} must have either duration or distance, but not both.`;
      }
    
      const numericFields = [
        ["durationSeconds", durationSeconds],
        ["distanceMeters", distanceMeters],
        ["targetPaceSecondsPerKm", targetPaceSecondsPerKm],
        ["repetitions", repetitions],
        ["recoverySeconds", recoverySeconds],
        ["restAfterSeconds", restAfterSeconds],
      ] as const;
    
      for (const [name, value] of numericFields) {
        if (
          value != null &&
          (
            typeof value !== "number" ||
            !Number.isInteger(value) ||
            value <= 0 ||
            value > 2147483647
          )
        ) {
          return `${label}: ${name} must be a positive whole number no greater than 2147483647.`;
        }
      }
    }
    return null;
  }

export async function GET(request?: Request) {
  await connection();
  const url = new URL(request?.url ?? "http://localhost/api/workouts");
  const source = url.searchParams.get("planId");
  const selectedId = url.searchParams.get("selectedId");
  if ((source !== null && source !== "manual" && !isUuid(source)) || (selectedId !== null && !isUuid(selectedId))) {
    return Response.json({ error: "Provide valid workout and plan IDs." }, { status: 400 });
  }
  if (!process.env.DATABASE_URL) return Response.json({ error: "Database is not configured." }, { status: 500 });
  try {
    const sql = neon(process.env.DATABASE_URL);
    let planId = source && source !== "manual" ? source : null;
    if (source === null && selectedId) {
      const selected = await sql`SELECT pw.plan_id FROM workouts w
        LEFT JOIN planned_workouts p ON p.workout_id = w.id
        LEFT JOIN training_plan_weeks pw ON pw.id = p.plan_week_id WHERE w.id = ${selectedId}::uuid`;
      if (!selected.length) return Response.json({ error: "Selected workout not found." }, { status: 404 });
      planId = selected[0]?.plan_id ?? null;
    }
    const plans = planId ? await sql`SELECT id, name FROM training_plans WHERE id = ${planId}::uuid` : [];
    if (planId && !plans.length) return Response.json({ error: "Saved plan not found." }, { status: 404 });
    const rows = await sql`
      SELECT w.id, w.name, w.workout_type, w.origin, w.created_at, COUNT(s.id) AS step_count,
        p.scheduled_date::text, tp.id AS plan_id, tp.name AS plan_name
      FROM workouts w LEFT JOIN workout_steps s ON s.workout_id = w.id
      LEFT JOIN planned_workouts p ON p.workout_id = w.id
      LEFT JOIN training_plan_weeks pw ON pw.id = p.plan_week_id
      LEFT JOIN training_plans tp ON tp.id = pw.plan_id
      WHERE ((${planId}::uuid IS NULL AND w.origin = 'manual') OR tp.id = ${planId}::uuid OR w.id = ${selectedId}::uuid)
      GROUP BY w.id, p.id, tp.id
      ORDER BY CASE WHEN w.id = ${selectedId}::uuid THEN 0 ELSE 1 END,
        p.scheduled_date ASC NULLS LAST, w.created_at DESC, w.id DESC
      LIMIT ${planId === null ? (selectedId ? 101 : 100) : null}
    `;
    return Response.json({
      plan: plans[0] ?? null,
      workouts: rows.map((row) => ({
        id: row.id, name: row.name, workoutType: row.workout_type, origin: row.origin,
        stepCount: Number(row.step_count), createdAt: row.created_at,
        scheduledDate: row.scheduled_date, planId: row.plan_id, planName: row.plan_name,
      })),
    });
  } catch { return Response.json({ error: "Unable to load workouts." }, { status: 500 }); }
}

export async function POST(request: Request) {

  let body: unknown;

  try{
    body = await request.json();
  }catch{
    return Response.json(
      { error: "Request body must contain a valid JSON object." },
      { status: 400 }
    );
  }

  const error = validateWorkout(body);

  if(error!== null){
    return Response.json(
      { error },
      { status: 400 }
    );
  }   

  const workout = body as WorkoutInput;
  const databaseUrl = process.env.DATABASE_URL;

  if(!databaseUrl){
    return Response.json(
      { error: "Database is not configured." },
      { status: 500 }
    );
  }

  try{
    const sql = neon(databaseUrl);
    const workoutId = randomUUID();

    const [workoutRows] = await sql.transaction([
      sql`
      INSERT INTO workouts (id, name, workout_type)
      VALUES(
      ${workoutId},
      ${workout.name.trim()},
      ${workout.workoutType}
      )
      RETURNING id, name, workout_type, created_at
      `,

      ...workout.steps.map((step,index)=>sql`
        INSERT INTO workout_steps (
          workout_id,
          position,
          duration_seconds,
          distance_meters,
          target_pace_seconds_per_km,
          repetitions,
          recovery_seconds,
          rest_after_seconds
        ) 
          VALUES (
          ${workoutId},
          ${index + 1},
          ${step.durationSeconds ?? null},
          ${step.distanceMeters ?? null},
          ${step.targetPaceSecondsPerKm ?? null},
          ${step.repetitions ?? 1},
          ${step.recoverySeconds ?? null},
          ${step.restAfterSeconds ?? null}
        )   

      `)
    ]);

    const savedWorkout = workoutRows[0];

    return Response.json(
      {
        workout:{
          id: savedWorkout.id,
          name: savedWorkout.name,
          workoutType: savedWorkout.workout_type,
          stepCount: workout.steps.length,
          createdAt: savedWorkout.created_at
        }
      },
      {status: 201}
    );
} catch{
  return Response.json(
    { error: "Unable to save workout." },
      { status: 500 }
    );
  }
}
