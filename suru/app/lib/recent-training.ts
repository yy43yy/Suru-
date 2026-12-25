import type { NeonQueryFunction } from "@neondatabase/serverless";

export async function loadRecentTraining(
  sql: NeonQueryFunction<false, false>,
  date: string
) {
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

  const training = totals[0];

  return {
    startDate: training.start_date,
    endDate: training.end_date,
    runCount: Number(training.run_count),
    totalDistanceKm: Number(training.total_distance_meters) / 1000,
  };
}