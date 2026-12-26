import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";
import { summarizeWorkout } from "@/app/lib/workout-summary";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  await connection();

  const { id } = await params;

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    return Response.json(
      { error: "Invalid workout ID." },
      { status: 400 }
    );
  }

  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    return Response.json(
      { error: "Database is not configured." },
      { status: 500 }
    );
  }

  try {
    const sql = neon(databaseUrl);

    const workouts = await sql`
      SELECT w.id, w.name, w.workout_type, w.created_at, w.origin, w.explanation,
        p.scheduled_date::text, tp.id AS plan_id, tp.name AS plan_name
      FROM workouts w LEFT JOIN planned_workouts p ON p.workout_id = w.id
      LEFT JOIN training_plan_weeks pw ON pw.id = p.plan_week_id
      LEFT JOIN training_plans tp ON tp.id = pw.plan_id
      WHERE w.id = ${id}::uuid
    `;

    const workout = workouts[0];

    if (!workout) {
      return Response.json(
        { error: "Workout not found." },
        { status: 404 }
      );
    }

    const steps = await sql`
      SELECT
        id,
        position,
        duration_seconds,
        distance_meters,
        target_pace_seconds_per_km,
        repetitions,
        recovery_seconds,
        rest_after_seconds
        , label, step_role, effort, pace_fast_seconds_per_km, pace_slow_seconds_per_km
      FROM workout_steps
      WHERE workout_id = ${id}::uuid
      ORDER BY position ASC
    `;

    const workoutSteps = steps.map((step) => ({
      id: step.id,
      position: step.position,
      durationSeconds: step.duration_seconds,
      distanceMeters: step.distance_meters,
      targetPaceSecondsPerKm: step.target_pace_seconds_per_km,
      repetitions: step.repetitions,
      recoverySeconds: step.recovery_seconds,
      restAfterSeconds: step.rest_after_seconds,
      label: step.label,
      role: step.step_role,
      effort: step.effort,
      paceRange: step.pace_fast_seconds_per_km === null ? null : {
        fastSecondsPerKm: step.pace_fast_seconds_per_km,
        slowSecondsPerKm: step.pace_slow_seconds_per_km,
      },
    }));
    
    const summary = summarizeWorkout(workoutSteps);

    return Response.json({
      workout: {
        id: workout.id,
        name: workout.name,
        workoutType: workout.workout_type,
        createdAt: workout.created_at,
        origin: workout.origin,
        explanation: workout.explanation,
        planId: workout.plan_id,
        planName: workout.plan_name,
        scheduledDate: workout.scheduled_date,
        steps: workoutSteps,
        summary: summary,
        },
      },
    );
  } catch {
    return Response.json(
      { error: "Unable to load the workout." },
      { status: 500 }
    );
  }
}
