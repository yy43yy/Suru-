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
      SELECT id, name, workout_type, created_at
      FROM workouts
      WHERE id = ${id}::uuid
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
    }));
    
    const summary = summarizeWorkout(workoutSteps);

    return Response.json({
      workout: {
        id: workout.id,
        name: workout.name,
        workoutType: workout.workout_type,
        createdAt: workout.created_at,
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