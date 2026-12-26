import type { AvailableTrainingDate } from "./training-plan-dates";
import type { TrainingGoalInput, Weekday } from "./training-plan-input";
import type { TrainingPlanWeek } from "./training-plan-weeks";
import type { WeeklyTrainingTarget } from "./training-plan-target";

export type PlannedRunningDate = AvailableTrainingDate & {
  isPreferredLongRunDay: boolean;
};

export type PlannedTrainingWeek = TrainingPlanWeek & {
  isPartialWeek: boolean;
  runLimit: number;
  plannedDates: PlannedRunningDate[];
};

const millisecondsPerDay = 24 * 60 * 60 * 1000;
const dayNumber = (date: string) =>
  Date.parse(`${date}T00:00:00Z`) / millisecondsPerDay;

// There are at most seven candidates, so comparing every combination is small.
// Prefer fewer consecutive-day pairs, then gaps closer to 7 / weekly frequency.
// Equal scores keep the earliest combination, making the result repeatable.
function chooseDates(
  candidates: AvailableTrainingDate[],
  count: number,
  preferredDay: Weekday | null,
  previousRun: string | null,
  weeklyFrequency: number
): AvailableTrainingDate[] {
  const preferredDate = candidates.find((entry) => entry.weekday === preferredDay);
  let best: AvailableTrainingDate[] = [];
  let bestConsecutivePairs = Infinity;
  let bestSpacingPenalty = Infinity;

  function compare(selection: AvailableTrainingDate[]) {
    if (preferredDate && !selection.includes(preferredDate)) return;

    let previous = previousRun === null ? null : dayNumber(previousRun);
    let consecutivePairs = 0;
    let spacingPenalty = 0;

    for (const entry of selection) {
      const current = dayNumber(entry.date);
      if (previous !== null) {
        const gap = current - previous;
        if (gap === 1) consecutivePairs++;
        // Integer form of distance from the preferred average gap.
        spacingPenalty += (gap * weeklyFrequency - 7) ** 2;
      }
      previous = current;
    }

    if (
      consecutivePairs < bestConsecutivePairs ||
      (consecutivePairs === bestConsecutivePairs && spacingPenalty < bestSpacingPenalty)
    ) {
      best = [...selection];
      bestConsecutivePairs = consecutivePairs;
      bestSpacingPenalty = spacingPenalty;
    }
  }

  function visit(start: number, selection: AvailableTrainingDate[]) {
    if (selection.length === count) {
      compare(selection);
      return;
    }

    const stillNeeded = count - selection.length;
    for (let index = start; index <= candidates.length - stillNeeded; index++) {
      selection.push(candidates[index]);
      visit(index + 1, selection);
      selection.pop();
    }
  }

  visit(0, []);
  return best;
}

export function selectPlannedRunningDates(
  weeks: TrainingPlanWeek[],
  goal: Pick<
    TrainingGoalInput,
    "trainingDaysPerWeek" | "preferredLongRunDay"
  >,
  runTargets?: number | WeeklyTrainingTarget[]
): PlannedTrainingWeek[] {
  // Preserve the earlier first-week-only override for existing callers.
  const firstWeekRunCount = typeof runTargets === "number" ? runTargets : undefined;
  const weeklyTargets = Array.isArray(runTargets) ? runTargets : undefined;

  if (weeklyTargets && weeklyTargets.length !== weeks.length) {
    throw new Error("Each training week must have a matching workload target.");
  }

  const { trainingDaysPerWeek, preferredLongRunDay } = goal;
  if (!Number.isInteger(trainingDaysPerWeek) || trainingDaysPerWeek < 1 || trainingDaysPerWeek > 7) {
    throw new Error("Training days per week must be a whole number from 1 to 7.");
  }

  if (
    firstWeekRunCount !== undefined &&
    (
      !Number.isInteger(firstWeekRunCount) ||
      firstWeekRunCount < 0 ||
      firstWeekRunCount > 7
    )
  ) {
    throw new Error(
      "First-week run count must be a whole number from 0 to 7."
    );
  }

  let previousRun: string | null = null;

  return weeks.map((week, index) => {
    const daysInWeek = dayNumber(week.endDate) - dayNumber(week.startDate) + 1;
    if (!Number.isInteger(daysInWeek) || daysInWeek < 1 || daysInWeek > 7 || week.availableDates.length > 7) {
      throw new Error("Provide valid training weeks with at most seven available dates.");
    }

    // Scheduling policy: partial calendar weeks get a proportional cap, rounded up.
    // This chooses dates only; workout load and goal feasibility are separate steps.
    const defaultRunLimit = Math.ceil(
      trainingDaysPerWeek * daysInWeek / 7
    );
    
    const target = weeklyTargets?.[index];
    if (target && (
      target.weekNumber !== week.weekNumber ||
      target.startDate !== week.startDate ||
      target.endDate !== week.endDate ||
      !Number.isInteger(target.runCount) ||
      target.runCount < 0 ||
      target.runCount > 7
    )) {
      throw new Error("Each workload target must match its week and contain a valid run count.");
    }

    const overrideRunCount = target?.runCount ?? (index === 0 ? firstWeekRunCount : undefined);
    const runLimit = overrideRunCount ?? defaultRunLimit;
    
    const candidates = [...week.availableDates].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    
    if (
      overrideRunCount !== undefined &&
      (
        overrideRunCount > defaultRunLimit ||
        overrideRunCount > candidates.length
      )
    ) {
      throw new Error(
        "The workload target exceeds the weekly limit or available dates."
      );
    }
    
    const count = Math.min(runLimit, candidates.length);
    // With weekly targets, space dates using that week's actual requested load.
    const spacingFrequency = target
      ? target.runCount * 7 / daysInWeek
      : trainingDaysPerWeek;
    const selected = count === 0 ? [] : chooseDates(
      candidates, count, preferredLongRunDay, previousRun, spacingFrequency
    );

    if (selected.length) previousRun = selected[selected.length - 1].date;

    return {
      ...week,
      isPartialWeek: daysInWeek < 7,
      runLimit,
      plannedDates: selected.map((entry) => ({
        ...entry,
        isPreferredLongRunDay: entry.weekday === preferredLongRunDay,
      })),
    };
  });
}
