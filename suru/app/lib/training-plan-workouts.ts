import type { PlannedRunningDate, PlannedTrainingWeek } from "./training-plan-schedule";
import type { WeeklyTrainingTarget } from "./training-plan-target";
import type { WorkoutSummaryStep } from "./workout-summary";

export type PlannedWorkoutDraft = PlannedRunningDate & {
  name: string;
  workoutType: "easy";
  steps: (
    WorkoutSummaryStep & {
      targetPaceSecondsPerKm: number | null;
    }
  )[];
};

export function buildFirstWeekWorkouts(
    target: WeeklyTrainingTarget,
    week: PlannedTrainingWeek
  ): PlannedWorkoutDraft[] {
    if (
      target.weekNumber !== week.weekNumber ||
      target.startDate !== week.startDate ||
      target.endDate !== week.endDate
    ) {
      throw new Error("The workout dates must match the target week.");
    }
  
    const dates = [...week.plannedDates].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
  
    if (
      !Number.isInteger(target.runCount) ||
      target.runCount < 0 ||
      target.runCount > 7 ||
      dates.length !== target.runCount
    ) {
      throw new Error("Selected dates must match the target run count.");
    }
  
    if (
      new Set(dates.map((entry) => entry.date)).size !== dates.length ||
      dates.some(
        (entry) =>
          entry.date < target.startDate ||
          entry.date > target.endDate
      )
    ) {
      throw new Error("Workout dates must be unique and inside the target week.");
    }
  
    const totalMeters = target.totalDistanceMeters;
  
    if (!Number.isSafeInteger(totalMeters) || totalMeters < 0) {
      throw new Error("Distance budget must be a non-negative whole number of metres.");
    }
  
    if (dates.length === 0) {
      if (totalMeters !== 0) {
        throw new Error("A distance budget needs at least one running date.");
      }
  
      return [];
    }
  
    const baseMeters = Math.floor(totalMeters / dates.length);
    const remainderMeters = totalMeters % dates.length;
  
    const largestStepMeters =
      baseMeters + (remainderMeters > 0 ? 1 : 0);
  
    if (baseMeters < 1 || largestStepMeters > 2147483647) {
      throw new Error("Generated distances must fit the workout step limits.");
    }
  
    return dates.map((plannedDate, index) => ({
      ...plannedDate,
      name: "Easy run",
      workoutType: "easy",
      steps: [
        {
          durationSeconds: null,
          distanceMeters:
            baseMeters + (index < remainderMeters ? 1 : 0),
          targetPaceSecondsPerKm: null,
          repetitions: 1,
          recoverySeconds: null,
          restAfterSeconds: null,
        },
      ],
    }));
  }