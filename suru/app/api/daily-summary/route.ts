import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";
import { assessWorkout } from "@/app/lib/workout-assessment";

import { loadWorkoutContext } from "@/app/lib/workout-context";
import { loadCheckin } from "@/app/lib/checkin-loader";
import { loadRecentTraining } from "@/app/lib/recent-training";
import { isValidDate } from "@/app/lib/date-validation";


export async function GET(request: Request) {
  await connection();

  const url = new URL(request.url);
  const date = url.searchParams.get("date") ?? "";
  if (!isValidDate(date)) {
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

    const checkin = await loadCheckin(sql, date);

    const recentTraining = await loadRecentTraining(sql, date);




    const plannedWorkout = await loadWorkoutContext(
      sql,
      checkin?.workoutId ?? null
    );

    const assessment = assessWorkout(checkin, plannedWorkout);

    return Response.json({
      date,
      assessment,
      plannedWorkout,
      checkin,
      recentTraining,
    });
  } catch {
    return Response.json(
      { error: "Unable to load the daily summary." },
      { status: 500 }
    );
  }
}
