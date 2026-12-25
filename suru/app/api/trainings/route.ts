import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";
import { isValidDate } from "@/app/lib/date-validation";


export async function GET(request: Request){
    await connection();

    const url = new URL(request.url);
  const date = url.searchParams.get("date");

if (date !== null && !isValidDate(date)) {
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
      training_date::text AS date,
      distance_meters,
      duration_seconds,
      effort,
      created_at
    FROM training_sessions
    WHERE (
      ${date}::date IS NULL
      OR training_date = ${date}::date
    )
    ORDER BY training_date DESC, created_at DESC, id DESC
    LIMIT ${date === null ? 100 : null}
  `;
        const trainings = rows.map((row)=>({
            id: row.id,
            date: row.date,
            distanceKm: row.distance_meters / 1000,
            durationMinutes: row.duration_seconds / 60,
            effort: row.effort,
            createdAt: row.created_at,
        }))

        return Response.json({ trainings: trainings });
    }catch{
        return Response.json(
            { error: "Failed to retrieve training sessions." },
            { status: 500 }
          );
    }

}

export async function POST(request: Request) {

    let body;

    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: "Request body must contain valid JSON." },
        { status: 400 }
      );
    }

    if(body == null || typeof body !== "object" || Array.isArray(body)){
      return Response.json(
        { error: "Invalid JSON body." },
        { status: 400 }
      );
    }

    const { date, distanceKm, durationMinutes } = body;
    const effort = body.effort ?? null;

    if(typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    ){
      return Response.json(
        { error: "Invalid date format. Expected YYYY-MM-DD." },
        { status: 400 }
      );
    }
    
    if (
      typeof distanceKm !== "number" ||
      !Number.isFinite(distanceKm) ||
      distanceKm < 0.01
    ) {
      return Response.json(
        { error: "Distance must be a number of at least 0.01 km." },
        { status: 400 }
      );
    }


  if (
  typeof durationMinutes !== "number" ||
  !Number.isFinite(durationMinutes) ||
  durationMinutes < 1
) {
  return Response.json(
    { error: "Duration must be a number of at least 1 minute." },
    { status: 400 }
  );
}

if (
  effort !== null &&
  (
    typeof effort !== "number" ||
    !Number.isInteger(effort) ||
    effort < 1 ||
    effort > 10
  )
) {
  return Response.json(
    { error: "Effort must be a whole number from 1 to 10." },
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


const distanceMeters = Math.round(distanceKm * 1000);
const durationSeconds = Math.round(durationMinutes * 60);

if (
  !Number.isSafeInteger(distanceMeters) ||
  !Number.isSafeInteger(durationSeconds) ||
  distanceMeters > 2147483647 ||
  durationSeconds > 2147483647
) {
  return Response.json(
    { error: "Distance or duration is too large." },
    { status: 400 }
  );
}

try{
  const sql = neon(databaseUrl);

  const rows = await sql`
  INSERT INTO training_sessions (
  training_date,
  distance_meters,
  duration_seconds,
  effort
  )
  VALUES (
    ${date},
    ${distanceMeters},
    ${durationSeconds},
    ${effort}

  )
  RETURNING
    id,
    training_date::text AS date, 
    distance_meters, 
    duration_seconds, 
    effort,
    created_at
  `;

  const row = rows[0];
  return Response.json(
    {
      training: {
        id: row.id,
        date: row.date,
        distanceKm: row.distance_meters / 1000,
        durationMinutes: row.duration_seconds / 60,
        effort: row.effort,
        createdAt: row.created_at,
      },
    },
    { status: 201 }
  );
} catch {
  return Response.json(
    { error: "Unable to save training." },
    { status: 500 }
  );
}
}
