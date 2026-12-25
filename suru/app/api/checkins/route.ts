import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";
import { assessWorkout } from "@/app/lib/workout-assessment";
import { loadWorkoutContext } from "@/app/lib/workout-context";
import {
  validateCheckinReadings,
  checkinReadingsFromRow,
  type CheckinReadings,
  type ReadingFieldsProvided,
} from "@/app/lib/checkin-readings";

type CheckinInput = CheckinReadings & {
  date: string;
  sleepMinutes: number | null;
  energy: string;
  fatigue: string;
  soreness: string;
  workoutId: string | null;
  readingFieldsProvided: ReadingFieldsProvided;
};

type CheckinValidation =
  | { data: CheckinInput; error?: never }
  | { error: string; data?: never };

// POST and PATCH accept the same fields and use the same validation rules.
function validateCheckin(body: unknown): CheckinValidation {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Request body must contain a valid JSON object." };
  }

  const {
    date,
    energy,
    fatigue,
    soreness,
    sleepHours = null,
    workoutId = null,
  } = body as Record<string, unknown>;

  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { error: "Provide a valid date in YYYY-MM-DD format." };
  }

  const parsedDate = new Date(`${date}T00:00:00Z`);

  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date ||
    parsedDate.getUTCFullYear() < 1
  ) {
    return { error: "Provide a valid date in YYYY-MM-DD format." };
  }

  if (
    sleepHours !== null &&
    (typeof sleepHours !== "number" ||
      !Number.isFinite(sleepHours) ||
      sleepHours < 0 ||
      sleepHours > 24)
  ) {
    return { error: "Sleep hours must be between 0 and 24." };
  }

  if (
    typeof energy !== "string" ||
    !["low", "normal", "high"].includes(energy) ||
    typeof fatigue !== "string" ||
    !["low", "moderate", "high"].includes(fatigue) ||
    typeof soreness !== "string" ||
    !["none", "mild", "significant", "pain"].includes(soreness)
  ) {
    return { error: "Invalid energy, fatigue, or soreness value." };
  }

  if (
    workoutId !== null &&
    (
      typeof workoutId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workoutId)
    )
  ) {
    return {
      error: "Workout ID must be a valid UUID or null.",
    };
  }

  const readings = validateCheckinReadings(body as Record<string, unknown>);
  if (!readings.ok) return { error: readings.error };

  return {
    data: {
      date,
      sleepMinutes: sleepHours === null ? null : Math.round(sleepHours * 60),
      energy,
      fatigue,
      soreness,
      workoutId,
      ...readings.values,
      readingFieldsProvided: readings.provided,
    },
  };
}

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

    try{
        const sql = neon(databaseUrl);

        const rows = await sql`
            SELECT
                id,
                checkin_date::text AS date,
                sleep_minutes,
                energy,
                fatigue,
                soreness,
                workout_id,
                hrv_ms,
                hrv_status,
                hrv_metric,
                resting_hr_bpm,
                measurement_source,
                created_at
            FROM daily_checkins
            WHERE checkin_date = ${date}::date
        `;


        const row = rows[0];
        
        return Response.json({
            checkin: row
              ? {
                  id: row.id,
                  date: row.date,
                  sleepHours:
                    row.sleep_minutes === null
                      ? null
                      : row.sleep_minutes / 60,
                  energy: row.energy,
                  fatigue: row.fatigue,
                  soreness: row.soreness,
                  workoutId: row.workout_id,
                  ...checkinReadingsFromRow(row),
                  createdAt: row.created_at,
                }
              : null,
          });
    } catch {
        return Response.json(
          { error: "Unable to load the daily check-in." },
          { status: 500 }
        );
      }

}


export async function POST(request: Request) {
    let body;

    try{
            
            body = await request.json();
    }catch{
        return Response.json(
            { error: "Request body must contain valid JSON." },
            { status: 400 }
          );
    }
    
    const validation = validateCheckin(body);

    if (validation.data === undefined) {
        return Response.json(
            { error: validation.error },
            { status: 400 }
        );
    }

    const {
      date, sleepMinutes, energy, fatigue, soreness, workoutId,
      hrvMs, hrvStatus, hrvMetric, restingHrBpm, measurementSource,
    } = validation.data;

      const databaseUrl = process.env.DATABASE_URL;

      if(!databaseUrl){
        return Response.json(
            { error: "Database is not configured." },
            { status: 500 }
          );
      }




      try{
        const sql = neon(databaseUrl);

        const rows = await sql`
            INSERT INTO daily_checkins (
            checkin_date,
            sleep_minutes,
            energy,
            fatigue,
            soreness,
            workout_id,
            hrv_ms,
            hrv_status,
            hrv_metric,
            resting_hr_bpm,
            measurement_source
        )
        VALUES (
            ${date}::date,
            ${sleepMinutes},
            ${energy},
            ${fatigue},
            ${soreness},
            ${workoutId}::uuid,
            ${hrvMs},
            ${hrvStatus},
            ${hrvMetric},
            ${restingHrBpm},
            ${measurementSource}
        )
        ON CONFLICT (checkin_date) DO NOTHING
        RETURNING 
        id,
        checkin_date::text AS date,
        sleep_minutes,
        energy,
        fatigue,
        soreness,
        workout_id,
        hrv_ms,
        hrv_status,
        hrv_metric,
        resting_hr_bpm,
        measurement_source,
        created_at;
        `;
    
        const row = rows[0];

        if (!row) {
          return Response.json(
            { error: "A check-in already exists for this date." },
            { status: 409 }
          );
        }

        const plannedWorkout = await loadWorkoutContext(sql, row.workout_id);

        const assessment = assessWorkout({
            energy: row.energy,
            fatigue: row.fatigue,
            soreness: row.soreness,
            hrvStatus: row.hrv_status ?? null,
        }, plannedWorkout);

        return Response.json(
            {
              checkin: {
                id: row.id,
                date: row.date,
                sleepHours:
                  row.sleep_minutes === null ? null : row.sleep_minutes / 60,
                energy: row.energy,
                fatigue: row.fatigue,
                soreness: row.soreness,
                workoutId: row.workout_id,
                ...checkinReadingsFromRow(row),
                createdAt: row.created_at,
              },
              assessment,
              plannedWorkout,
            },
            { status: 201 }
          );
        } catch {
          return Response.json(
            { error: "Unable to save the daily check-in." },
            { status: 500 }
          );

      }

}


export async function PATCH(request: Request) {
    let body;

    try{
            
            body = await request.json();
    }catch{
        return Response.json(
            { error: "Request body must contain valid JSON." },
            { status: 400 }
          );
    }
    
    const validation = validateCheckin(body);

    if (validation.data === undefined) {
        return Response.json(
            { error: validation.error },
            { status: 400 }
        );
    }

    const {
      date, sleepMinutes, energy, fatigue, soreness, workoutId,
      hrvMs, hrvStatus, hrvMetric, restingHrBpm, measurementSource, readingFieldsProvided,
    } = validation.data;

      const databaseUrl = process.env.DATABASE_URL;

      if(!databaseUrl){
        return Response.json(
            { error: "Database is not configured." },
            { status: 500 }
          );
      }




      try{
        const sql = neon(databaseUrl);

        const rows = await sql`
            UPDATE daily_checkins
            SET
                sleep_minutes = ${sleepMinutes},
                energy = ${energy},
                fatigue = ${fatigue},
                soreness = ${soreness},
                workout_id = ${workoutId}::uuid,
                hrv_ms = CASE WHEN ${readingFieldsProvided.hrvMs} THEN ${hrvMs}::double precision ELSE hrv_ms END,
                hrv_status = CASE WHEN ${readingFieldsProvided.hrvStatus} THEN ${hrvStatus}::text ELSE hrv_status END,
                hrv_metric = CASE WHEN ${readingFieldsProvided.hrvMetric} THEN ${hrvMetric}::text ELSE hrv_metric END,
                resting_hr_bpm = CASE WHEN ${readingFieldsProvided.restingHrBpm} THEN ${restingHrBpm}::smallint ELSE resting_hr_bpm END,
                measurement_source = CASE WHEN ${readingFieldsProvided.measurementSource} THEN ${measurementSource}::text ELSE measurement_source END
            WHERE checkin_date = ${date}::date
            RETURNING
                id,
                checkin_date::text AS date,
                sleep_minutes,
                energy,
                fatigue,
                soreness,
                workout_id,
                hrv_ms,
                hrv_status,
                hrv_metric,
                resting_hr_bpm,
                measurement_source,
                created_at
            `;
    
        const row = rows[0];

        if (!row) {
            return Response.json(
              { error: "No check-in exists for this date." },
              { status: 404 }
            );
        }

        const plannedWorkout = await loadWorkoutContext(sql, row.workout_id);

        const assessment = assessWorkout({
            energy: row.energy,
            fatigue: row.fatigue,
            soreness: row.soreness,
            hrvStatus: row.hrv_status ?? null,
        }, plannedWorkout);

        return Response.json(
            {
              checkin: {
                id: row.id,
                date: row.date,
                sleepHours:
                  row.sleep_minutes === null ? null : row.sleep_minutes / 60,
                energy: row.energy,
                fatigue: row.fatigue,
                soreness: row.soreness,
                workoutId: row.workout_id,
                ...checkinReadingsFromRow(row),
                createdAt: row.created_at,
              },
              assessment,
              plannedWorkout,
            },
            { status: 200 }
          );
        } catch {
          return Response.json(
            { error: "Unable to update the daily check-in." },
            { status: 500 }
          );

      }

}
