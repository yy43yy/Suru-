import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";
import { assessWorkout } from "@/app/lib/workout-assessment";

import { loadWorkoutContext } from "@/app/lib/workout-context";
import { checkinReadingsFromRow } from "@/app/lib/checkin-readings";

export async function GET(request: Request) {
  await connection();

  const url = new URL(request.url);
  const date = url.searchParams.get("date") ?? "";
  const parsedDate = new Date(`${date}T00:00:00Z`);

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date ||
    parsedDate.getUTCFullYear() < 1
  ) {
    return Response.json(
      { error: "Provide a valid date in YYYY-MM-DD format." },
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

    const checkins = await sql`
      SELECT
        sleep_minutes, energy, fatigue, soreness, workout_id,
        hrv_ms, hrv_status, hrv_metric, resting_hr_bpm, measurement_source
      FROM daily_checkins
      WHERE checkin_date = ${date}::date
    `;

    const totals = await sql`
      SELECT
        (${date}::date - 7)::text AS start_date,
        (${date}::date - 1)::text AS end_date,
        COUNT(*) AS run_count,
        COALESCE(SUM(distance_meters), 0) AS total_distance_meters
      FROM training_sessions
      WHERE training_date >= ${date}::date - 7
        AND training_date < ${date}::date
    `;

    const checkin = checkins[0];
    const training = totals[0];

    const plannedWorkout = await loadWorkoutContext(
      sql,
      checkin?.workout_id ?? null
    );

    const assessment = assessWorkout(
      checkin ? {
        energy: checkin.energy,
        fatigue: checkin.fatigue,
        soreness: checkin.soreness,
      } : null,
      plannedWorkout
    );

    return Response.json({
      date,
      assessment,
      plannedWorkout, 
      checkin: checkin
        ? {
            sleepHours:
              checkin.sleep_minutes === null
                ? null
                : checkin.sleep_minutes / 60,
            energy: checkin.energy,
            fatigue: checkin.fatigue,
            soreness: checkin.soreness,
            workoutId: checkin.workout_id,
            ...checkinReadingsFromRow(checkin),
          }
        : null,
      recentTraining: {
        startDate: training.start_date,
        endDate: training.end_date,
        runCount: Number(training.run_count),
        totalDistanceKm: Number(training.total_distance_meters) / 1000,
      },
    });
  } catch {
    return Response.json(
      { error: "Unable to load the daily summary." },
      { status: 500 }
    );
  }
}
