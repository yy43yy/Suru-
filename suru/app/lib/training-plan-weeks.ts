// indicate available weeks

import type { AvailableTrainingDate } from "./training-plan-dates";
import type { TrainingPlanWindow } from "./training-plan-window";

export type TrainingPlanWeek = {
  weekNumber: number;
  startDate: string;
  endDate: string;
  availableDates: AvailableTrainingDate[];
};

export function buildTrainingPlanWeeks(
  planningWindow: TrainingPlanWindow,
  availableTrainingDates: AvailableTrainingDate[]
): TrainingPlanWeek[] {
  const weeks: TrainingPlanWeek[] = [];

  const availableByDate = new Map(
    availableTrainingDates.map((entry) => [entry.date, entry])
  );

  const referenceMs = Date.parse(
    `${planningWindow.referenceDate}T00:00:00Z`
  );

  const millisecondsPerDay = 24 * 60 * 60 * 1000;

  for (
    let dayOffset = 1;
    dayOffset < planningWindow.daysUntilGoal;
    dayOffset++
  ) {
    const currentDate = new Date(
      referenceMs + dayOffset * millisecondsPerDay
    );

    const date = currentDate.toISOString().slice(0, 10);

    let week = weeks[weeks.length - 1];

    // Start the first week, or a new week every Monday.
    if (!week || currentDate.getUTCDay() === 1) {
      week = {
        weekNumber: weeks.length + 1,
        startDate: date,
        endDate: date,
        availableDates: [],
      };

      weeks.push(week);
    }

    week.endDate = date;

    const availableDate = availableByDate.get(date);

    if (availableDate) {
      week.availableDates.push(availableDate);
    }
  }

  return weeks;
}