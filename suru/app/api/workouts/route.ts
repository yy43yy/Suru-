import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";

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
  
    return null;
  }

export async function GET() {
  await connection();

  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    return Response.json(
      { error: "Database is not configured." },
      { status: 500 }
    );
  }

  try {
    const sql = neon(databaseUrl);

    const rows = await sql`
      SELECT
        workouts.id,
        workouts.name,
        workouts.workout_type,
        workouts.created_at,
        COUNT(workout_steps.id) AS step_count
      FROM workouts
      LEFT JOIN workout_steps
        ON workout_steps.workout_id = workouts.id
      GROUP BY workouts.id
      ORDER BY workouts.created_at DESC, workouts.id DESC
      LIMIT 100
    `;

    return Response.json({
      workouts: rows.map((row) => ({
        id: row.id,
        name: row.name,
        workoutType: row.workout_type,
        stepCount: Number(row.step_count),
        createdAt: row.created_at,
      })),
    });
  } catch {
    return Response.json(
      { error: "Unable to load workouts." },
      { status: 500 }
    );
  }
}