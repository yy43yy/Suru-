import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";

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
    
    if(body===null || typeof body !== "object" || Array.isArray(body)){
        return Response.json(
            { error: "Request body must contain a valid JSON object." },
            { status: 400 }
          );
    }

    const {date,energy,fatigue,soreness} = body;
    const sleepHours = body.sleepHours??null;

    const parsedDate = new Date(`${date}T00:00:00Z`);

    if (
        typeof date !== "string" ||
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

      if (
        sleepHours !== null &&
        (typeof sleepHours !== "number" ||
          !Number.isFinite(sleepHours) ||
          sleepHours < 0 ||
          sleepHours > 24)
      ) {
        return Response.json(
          { error: "Sleep hours must be between 0 and 24." },
          { status: 400 }
        );
      }
      if (
        !["low", "normal", "high"].includes(energy) ||
        !["low", "moderate", "high"].includes(fatigue) ||
        !["none", "mild", "significant", "pain"].includes(soreness)
      ) {
        return Response.json(
          { error: "Invalid energy, fatigue, or soreness value." },
          { status: 400 }
        );
      }

      const databaseUrl = process.env.DATABASE_URL;

      if(!databaseUrl){
        return Response.json(
            { error: "Database is not configured." },
            { status: 500 }
          );
      }


      const sleepMinutes = sleepHours === null ? null : Math.round(sleepHours * 60);

      try{
        const sql = neon(databaseUrl);

        const rows = await sql`
            INSERT INTO daily_checkins (
            checkin_date,
            sleep_minutes,
            energy,
            fatigue,
            soreness
        )
        VALUES (
            ${date}::date,
            ${sleepMinutes},
            ${energy},
            ${fatigue},
            ${soreness}
        )
        ON CONFLICT (checkin_date) DO NOTHING
        RETURNING 
        id,
        checkin_date::text AS date,
        sleep_minutes,
        energy,
        fatigue,
        soreness,
        created_at;
        `;
    
        const row = rows[0];

        if (!row) {
          return Response.json(
            { error: "A check-in already exists for this date." },
            { status: 409 }
          );
        }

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
                createdAt: row.created_at,
              },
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
    
    if(body===null || typeof body !== "object" || Array.isArray(body)){
        return Response.json(
            { error: "Request body must contain a valid JSON object." },
            { status: 400 }
          );
    }

    const {date,energy,fatigue,soreness} = body;
    const sleepHours = body.sleepHours??null;

    const parsedDate = new Date(`${date}T00:00:00Z`);

    if (
        typeof date !== "string" ||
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

      if (
        sleepHours !== null &&
        (typeof sleepHours !== "number" ||
          !Number.isFinite(sleepHours) ||
          sleepHours < 0 ||
          sleepHours > 24)
      ) {
        return Response.json(
          { error: "Sleep hours must be between 0 and 24." },
          { status: 400 }
        );
      }
      if (
        !["low", "normal", "high"].includes(energy) ||
        !["low", "moderate", "high"].includes(fatigue) ||
        !["none", "mild", "significant", "pain"].includes(soreness)
      ) {
        return Response.json(
          { error: "Invalid energy, fatigue, or soreness value." },
          { status: 400 }
        );
      }

      const databaseUrl = process.env.DATABASE_URL;

      if(!databaseUrl){
        return Response.json(
            { error: "Database is not configured." },
            { status: 500 }
          );
      }


      const sleepMinutes = sleepHours === null ? null : Math.round(sleepHours * 60);

      try{
        const sql = neon(databaseUrl);

        const rows = await sql`
            UPDATE daily_checkins
            SET
                sleep_minutes = ${sleepMinutes},
                energy = ${energy},
                fatigue = ${fatigue},
                soreness = ${soreness}
            WHERE checkin_date = ${date}::date
            RETURNING
                id,
                checkin_date::text AS date,
                sleep_minutes,
                energy,
                fatigue,
                soreness,
                created_at
            `;
    
        const row = rows[0];

        if (!row) {
            return Response.json(
              { error: "No check-in exists for this date." },
              { status: 404 }
            );
          }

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
                createdAt: row.created_at,
              },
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