//CHECKS THE TRAINING DATE WHETHER IS USER AVAIL DATE then return avail training dates 


import type { Weekday } from "./training-plan-input";
import type { TrainingPlanWindow } from "./training-plan-window";

export type AvailableTrainingDate = {
  date: string;
  weekday: Weekday;
};

// JavaScript numbers weekdays from Sunday (0) to Saturday (6).
const weekdays: Weekday[] = [
  "sun",
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
];

export function getAvailableTrainingDates(
  planningWindow: TrainingPlanWindow,
  availableDays: Weekday[]
): AvailableTrainingDate[] {
  const dates: AvailableTrainingDate[] = [];
  const selectedDays = new Set(availableDays);

  const startMs = Date.parse(
    `${planningWindow.referenceDate}T00:00:00Z`
  );

  const millisecondsPerDay = 24 * 60 * 60 * 1000;

  for (
    let dayOffset = 1;
    dayOffset < planningWindow.daysUntilGoal;
    dayOffset++
  ) {
    const currentDate = new Date(
      startMs + dayOffset * millisecondsPerDay
    );

    const weekday = weekdays[currentDate.getUTCDay()];

    if (selectedDays.has(weekday)) {
      dates.push({
        date: currentDate.toISOString().slice(0, 10),
        weekday,
      });
    }
  }

  return dates;
}