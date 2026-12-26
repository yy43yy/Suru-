import type {
  RunnerProfileInput,
  TrainingGoalInput,
} from "./training-plan-input";
import type { TrainingPlanWeek } from "./training-plan-weeks";

export type TrainingWeekPhase =
  | "foundation"
  | "build"
  | "recovery"
  | "taper";

export type WeeklyTrainingTarget = {
  weekNumber: number;
  startDate: string;
  endDate: string;
  phase: TrainingWeekPhase;
  runCount: number;
  totalDistanceMeters: number;
  explanation: string;
};


type FirstWeekTargetResult =
  | { ok: true; data: WeeklyTrainingTarget }
  | { ok: false; error: string };

export function createFirstWeekTarget(
  profile: RunnerProfileInput,
  goal: TrainingGoalInput,
  firstWeek: TrainingPlanWeek | undefined
): FirstWeekTargetResult {
  if (!firstWeek) {
    return {
      ok: false,
      error: "There are no training days before the goal date.",
    };
  }

  // Inputs should already have passed validateTrainingPlanInput().
  if (
    profile.weeklyDistanceKm <= 0 ||
    profile.runningDaysPerWeek <= 0
  ) {
    return {
      ok: false,
      error:
        "A beginner starting-workload rule is needed before generating a target from a zero-running baseline.",
    };
  }

  const currentDistanceMeters = Math.floor(
    profile.weeklyDistanceKm * 1000
  );

  if (
    !Number.isSafeInteger(currentDistanceMeters) ||
    currentDistanceMeters <= 0
  ) {
    return {
      ok: false,
      error: "Current weekly distance must fit in positive whole metres.",
    };
  }

  const millisecondsPerDay = 24 * 60 * 60 * 1000;

  const startMs = Date.parse(`${firstWeek.startDate}T00:00:00Z`);
  const endMs = Date.parse(`${firstWeek.endDate}T00:00:00Z`);

  const daysInWeek = (endMs - startMs) / millisecondsPerDay + 1;
  const weekFraction = daysInWeek / 7;

  const startingFrequency = Math.min(
    profile.runningDaysPerWeek,
    goal.trainingDaysPerWeek
  );

  const runCount = Math.min(
    Math.ceil(startingFrequency * weekFraction),
    firstWeek.availableDates.length
  );

  const distanceFraction = Math.min(
    weekFraction,
    runCount / profile.runningDaysPerWeek
  );

  const totalDistanceMeters = Math.floor(
    currentDistanceMeters * distanceFraction
  );

  if (runCount > 0 && totalDistanceMeters < runCount) {
    return {
      ok: false,
      error: "The reported distance is too small to divide into these runs.",
    };
  }

  return {
    ok: true,
    data: {
      weekNumber: firstWeek.weekNumber,
      startDate: firstWeek.startDate,
      endDate: firstWeek.endDate,
      phase: "foundation",
      runCount,
      totalDistanceMeters,
      explanation:
        runCount === 0
          ? "No available running dates fall in this first week."
          : "This draft starts at or below your reported routine, with distance reduced for fewer running days or a partial week.",
    },
  };
}