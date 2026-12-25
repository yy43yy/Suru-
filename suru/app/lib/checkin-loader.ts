import type { NeonQueryFunction } from "@neondatabase/serverless";
import type { CheckinCondition } from "./workout-assessment";
import {
  checkinReadingsFromRow,
  type CheckinReadings,
} from "./checkin-readings";

export type SavedCheckin = CheckinCondition &
  CheckinReadings & {
    sleepHours: number | null;
    workoutId: string | null;
  };

export async function loadCheckin(
  sql: NeonQueryFunction<false, false>,
  date: string
): Promise<SavedCheckin | null> {
  const rows = await sql`
    SELECT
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
    FROM daily_checkins
    WHERE checkin_date = ${date}::date
  `;

  const row = rows[0];

  if (!row) return null;

  return {
    sleepHours:
      row.sleep_minutes === null ? null : row.sleep_minutes / 60,
    energy: row.energy,
    fatigue: row.fatigue,
    soreness: row.soreness,
    workoutId: row.workout_id,
    ...checkinReadingsFromRow(row),
  };
}