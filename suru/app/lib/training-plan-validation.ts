import { isValidDate } from "./date-validation";
import { getTrainingPlanWindow } from "./training-plan-window";
import type {
    PersonalBest,
    RunnerProfileInput,
    TrainingGoalInput,
    TrainingPlanInput,
    Weekday,
  } from "./training-plan-input";

type ProfileValidation =
  | { ok: true; data: RunnerProfileInput }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function isValidPersonalBest(
  value: unknown,
  today: string
): value is PersonalBest {
  if (!isRecord(value)) return false;

  return (
    typeof value.timeSeconds === "number" &&
    Number.isSafeInteger(value.timeSeconds) &&
    value.timeSeconds > 0 &&
    (
      value.achievedOn === null ||
      (
        isValidDate(value.achievedOn) &&
        value.achievedOn <= today
      )
    )
  );
}

export function validateRunnerProfile(
  body: unknown,
  today: string
): ProfileValidation {
  if (!isValidDate(today)) {
    return { ok: false, error: "Provide a valid reference date." };
  }

  if (!isRecord(body)) {
    return { ok: false, error: "Provide a valid runner profile." };
  }

  const { weeklyDistanceKm, runningDaysPerWeek } = body;

  if (
    typeof weeklyDistanceKm !== "number" ||
    !Number.isFinite(weeklyDistanceKm) ||
    weeklyDistanceKm < 0
  ) {
    return {
      ok: false,
      error: "Weekly distance must be a number of zero or more kilometres.",
    };
  }

  if (
    typeof runningDaysPerWeek !== "number" ||
    !Number.isInteger(runningDaysPerWeek) ||
    runningDaysPerWeek < 0 ||
    runningDaysPerWeek > 7
  ) {
    return {
      ok: false,
      error: "Running days per week must be a whole number from 0 to 7.",
    };
  }

  if ((weeklyDistanceKm === 0) !== (runningDaysPerWeek === 0)) {
    return {
      ok: false,
      error: "Weekly distance and running days must either both be zero or both be greater than zero.",
    };
  }

  const fiveKmBest = body.fiveKmBest ?? null;
  const tenKmBest = body.tenKmBest ?? null;

  if (fiveKmBest !== null && !isValidPersonalBest(fiveKmBest, today)) {
    return {
      ok: false,
      error: "5 km PB needs positive whole seconds and an achievedOn date no later than today, or null for an unknown date.",
    };
  }

  if (tenKmBest !== null && !isValidPersonalBest(tenKmBest, today)) {
    return {
      ok: false,
      error: "10 km PB needs positive whole seconds and an achievedOn date no later than today, or null for an unknown date.",
    };
  }

  return {
    ok: true,
    data: {
      weeklyDistanceKm,
      runningDaysPerWeek,
      fiveKmBest,
      tenKmBest,
    },
  };


}

type GoalValidation =
  | { ok: true; data: TrainingGoalInput }
  | { ok: false; error: string };

const weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

function isWeekday(value: unknown): value is Weekday {
  return typeof value === "string" && weekdays.includes(value);
}

export function validateTrainingGoal(
  body: unknown,
  today: string
): GoalValidation {
  if (!isValidDate(today)) {
    return { ok: false, error: "Provide a valid reference date." };
  }

  if (!isRecord(body)) {
    return { ok: false, error: "Provide a valid training goal." };
  }

  if (body.distanceKm !== 5) {
    return { ok: false, error: "This version supports a 5 km goal." };
  }

  const { targetDate, availableDays, goalType,trainingDaysPerWeek,} = body;

  if (!isValidDate(targetDate) || targetDate <= today) {
    return {
      ok: false,
      error: "Target date must be a valid date after today.",
    };
  }

  try {
    getTrainingPlanWindow(today, targetDate);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Provide a valid planning window.",
    };
  }

  if (
    !Array.isArray(availableDays) ||
    availableDays.length < 1 ||
    availableDays.length > 7 ||
    !availableDays.every(isWeekday)
  ) {
    return {
      ok: false,
      error: "Choose between 1 and 7 valid available weekdays.",
    };
  }

  if (new Set(availableDays).size !== availableDays.length) {
    return {
      ok: false,
      error: "Available weekdays must not contain duplicates.",
    };
  }

  if (
    typeof trainingDaysPerWeek !== "number" ||
    !Number.isInteger(trainingDaysPerWeek) ||
    trainingDaysPerWeek < 1 ||
    trainingDaysPerWeek > availableDays.length
  ) {
    return {
      ok: false,
      error:
        "Choose a whole number of training days between 1 and your number of available weekdays.",
    };
  }

  const preferredLongRunDay = body.preferredLongRunDay ?? null;

  if (
    preferredLongRunDay !== null &&
    (
      !isWeekday(preferredLongRunDay) ||
      !availableDays.includes(preferredLongRunDay)
    )
  ) {
    return {
      ok: false,
      error: "Preferred long-run day must be one of your available weekdays.",
    };
  }

  if (goalType !== "finish" && goalType !== "time") {
    return {
      ok: false,
      error: "Goal type must be finish or time.",
    };
  }

  const common = {
    distanceKm: 5 as const,
    targetDate,
    availableDays: [...availableDays],
    trainingDaysPerWeek,
    preferredLongRunDay,
  };

  const targetTimeSeconds = body.targetTimeSeconds ?? null;

  if (goalType === "finish") {
    if (targetTimeSeconds !== null) {
      return {
        ok: false,
        error: "A finish goal must not include a target time.",
      };
    }

    return {
      ok: true,
      data: {
        ...common,
        goalType: "finish",
        targetTimeSeconds: null,
      },
    };
  }

  if (
    typeof targetTimeSeconds !== "number" ||
    !Number.isSafeInteger(targetTimeSeconds) ||
    targetTimeSeconds <= 0
  ) {
    return {
      ok: false,
      error: "Target time must be a positive whole number of seconds.",
    };
  }

  return {
    ok: true,
    data: {
      ...common,
      goalType: "time",
      targetTimeSeconds,
    },
  };
}

type TrainingPlanValidation =
  | { ok: true; data: TrainingPlanInput }
  | { ok: false; error: string };

export function validateTrainingPlanInput(
  body: unknown,
  today: string
): TrainingPlanValidation {
  if (!isRecord(body)) {
    return {
      ok: false,
      error: "Provide a valid training plan input.",
    };
  }

  const profileResult = validateRunnerProfile(body.profile, today);

  if (!profileResult.ok) {
    return profileResult;
  }

  const goalResult = validateTrainingGoal(body.goal, today);

  if (!goalResult.ok) {
    return goalResult;
  }

  return {
    ok: true,
    data: {
      profile: profileResult.data,
      goal: goalResult.data,
    },
  };
}
