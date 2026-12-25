import type { NeonQueryFunction } from "@neondatabase/serverless";
import {
  summarizeWorkout,
  type WorkoutSummary,
} from "./workout-summary";

export type WorkoutContext = {
  id: string;
  name: string;
  workoutType: string;
  summary: WorkoutSummary;
};

export async function loadWorkoutContext(
  sql: NeonQueryFunction<false, false>,
  workoutId: string | null
): Promise<WorkoutContext | null> {
  if (workoutId === null) {
    return null;
  }

  const rows = await sql`
    SELECT
      workouts.id AS workout_id,
      workouts.name,
      workouts.workout_type,
      workout_steps.id AS step_id,
      workout_steps.duration_seconds,
      workout_steps.distance_meters,
      workout_steps.repetitions,
      workout_steps.recovery_seconds,
      workout_steps.rest_after_seconds
    FROM workouts
    LEFT JOIN workout_steps
      ON workout_steps.workout_id = workouts.id
    WHERE workouts.id = ${workoutId}::uuid
    ORDER BY workout_steps.position ASC
  `;

  const workout = rows[0];

  if (!workout) {
    return null;
  }

  const steps = rows
    .filter((row) => row.step_id !== null)
    .map((row) => ({
      durationSeconds: row.duration_seconds,
      distanceMeters: row.distance_meters,
      repetitions: row.repetitions,
      recoverySeconds: row.recovery_seconds,
      restAfterSeconds: row.rest_after_seconds,
    }));

  return {
    id: workout.workout_id,
    name: workout.name,
    workoutType: workout.workout_type,
    summary: summarizeWorkout(steps),
  };
}