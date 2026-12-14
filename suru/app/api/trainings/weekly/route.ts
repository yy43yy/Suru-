import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";

export async function GET(request:Request){
    await connection();

    const url = new URL(request.url);
    const weekStart = url.searchParams.get("weekStart");

    if (!weekStart || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
        return Response.json(
          { error: "Provide weekStart in YYYY-MM-DD format." },
          { status: 400 }
        );
      }


      const start = new Date(`${weekStart}T00:00:00Z`);

      if (
        Number.isNaN(start.getTime()) ||
        start.toISOString().slice(0, 10) !== weekStart ||
        start.getUTCDay() !== 1 ||
        start.getUTCFullYear() < 1
      ) {
        return Response.json(
          { error: "weekStart must be a valid Monday." },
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
    
        const rows = await sql`
        SELECT
          date_trunc('week', training_date)::date::text AS week_start,
          SUM(distance_meters) AS total_meters
        FROM training_sessions
        WHERE training_date >= ${weekStart}::date - INTERVAL '9 weeks'
          AND training_date < ${weekStart}::date + INTERVAL '1 week'
        GROUP BY week_start
        ORDER BY week_start
      `;
      const totalsByWeek = new Map<string, number>(
        rows.map((row) => [
          row.week_start,
          Number(row.total_meters),
        ])
      );
      
      const weeks = Array.from({ length: 10 }, (_, index) => {
        const monday = new Date(start.getTime());
      
        monday.setUTCDate(
          monday.getUTCDate() - (9 - index) * 7
        );
      
        const sunday = new Date(monday.getTime());
        sunday.setUTCDate(sunday.getUTCDate() + 6);
      
        const startDate = monday.toISOString().slice(0, 10);
        const endDate = sunday.toISOString().slice(0, 10);
      
        return {
          weekStart: startDate,
          weekEnd: endDate,
          distanceKm: (totalsByWeek.get(startDate) ?? 0) / 1000,
        };
      });
      
      return Response.json({
        weekStart,
        totalDistanceKm: weeks[9].distanceKm,
        weeks,
      });
      } catch {
        return Response.json(
          { error: "Unable to load weekly distance." },
          { status: 500 }
        );
      }
    
}