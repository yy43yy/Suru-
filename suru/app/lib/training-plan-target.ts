import type {
  RunnerProfileInput,
  TrainingGoalInput,
} from "./training-plan-input";
import type { TrainingPlanWeek } from "./training-plan-weeks";
import { TRAINING_PLAN_POLICY } from "./training-plan-policy";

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
  qualityWorkoutType: "tempo" | "intervals" | null;
  runCount: number;
  totalDistanceMeters: number;
  explanation: string;
};


type WeeklyTargetResult  =
  | { ok: true; data: WeeklyTrainingTarget }
  | { ok: false; error: string };

  function createBaselineWeekTarget(
    profile: RunnerProfileInput,
    goal: TrainingGoalInput,
    week: TrainingPlanWeek | undefined
  ): WeeklyTargetResult {
  if (!week) {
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

  const startMs = Date.parse(`${week.startDate}T00:00:00Z`);
  const endMs = Date.parse(`${week.endDate}T00:00:00Z`);

  const daysInWeek = (endMs - startMs) / millisecondsPerDay + 1;
  if (!Number.isInteger(daysInWeek) || daysInWeek < 1 || daysInWeek > 7) {
    return { ok: false, error: "A training week must contain between 1 and 7 valid calendar days." };
  }
  const weekFraction = daysInWeek / 7;

  const startingFrequency = Math.min(
    profile.runningDaysPerWeek,
    goal.trainingDaysPerWeek
  );

  const runCount = Math.min(
    Math.ceil(startingFrequency * weekFraction),
    week.availableDates.length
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
      weekNumber: week.weekNumber,
      startDate: week.startDate,
      endDate: week.endDate,
      phase: "foundation",
      qualityWorkoutType: null,
      runCount,
      totalDistanceMeters,
      explanation:
        runCount === 0
          ? "No available running dates fall in this week."
          : "This draft starts at or below your reported routine, with distance reduced for fewer running days or a partial week.",
    },
  };
}

export function createFirstWeekTarget(
  profile: RunnerProfileInput,
  goal: TrainingGoalInput,
  firstWeek: TrainingPlanWeek | undefined
): WeeklyTargetResult {
  return createBaselineWeekTarget(profile, goal, firstWeek);
}

type WeeklyTargetsResult =
  | { ok: true; data: WeeklyTrainingTarget[] }
  | { ok: false; error: string };


export function buildWeeklyTrainingTargets(
  profile: RunnerProfileInput,
  goal: TrainingGoalInput,
  weeks: TrainingPlanWeek[]
): WeeklyTargetsResult {
  if (weeks.length === 0) {
    return { ok: false, error: "There are no training weeks before the goal date." };
  }

  const goalMs = Date.parse(`${goal.targetDate}T00:00:00Z`);
  if (!Number.isFinite(goalMs)) {
    return { ok: false, error: "Provide a valid goal date before building weekly targets." };
  }

  const baselines: WeeklyTrainingTarget[] = [];
  for (const week of weeks) {
    const result = createBaselineWeekTarget(profile, goal, week);
    if (!result.ok) {
      return { ok: false, error: `Week ${week.weekNumber}: ${result.error}` };
    }
    baselines.push(result.data);
  }

  const dayMs = 24 * 60 * 60 * 1000;
  const spanDays = (week: WeeklyTrainingTarget) =>
    (Date.parse(`${week.endDate}T00:00:00Z`) - Date.parse(`${week.startDate}T00:00:00Z`)) / dayMs + 1;
  const fullWeekCount = baselines.filter((week) => spanDays(week) === 7).length;
  const canBuild = fullWeekCount >= TRAINING_PLAN_POLICY.minimumFullWeeksForBuild;
  const taperCutoffMs = goalMs - TRAINING_PLAN_POLICY.taperLookbackDays * dayMs;
  const goalFocus = goal.goalType === "finish" ? "5 km completion goal" : "5 km time goal";
  const targets: WeeklyTrainingTarget[] = [];

  let buildLevel = 1;
  let returningFromRecovery = false;
  let buildWeekCount = 0;
  let qualityWeekCount = 0;

  for (const [index, baseline] of baselines.entries()) {
    let phase: TrainingWeekPhase = "foundation";
    let qualityWorkoutType: WeeklyTrainingTarget["qualityWorkoutType"] = null;
    let multiplier = 1;
    let reason = "Establish the starting budget from your reported routine.";
    const endMs = Date.parse(`${baseline.endDate}T00:00:00Z`);

    if (index > 0 && baseline.runCount === 0) {
      reason = "No running slots fall in this week, so no distance is assigned.";
    } else if (index > 0 && endMs >= taperCutoffMs) {
      // Reduce the entire calendar week when it overlaps the final seven days.
      // A midweek goal can therefore produce two taper calendar sections.
      phase = "taper";
      multiplier = buildLevel * TRAINING_PLAN_POLICY.taperDistanceFraction;
      reason = `This week overlaps the final ${TRAINING_PLAN_POLICY.taperLookbackDays} days before your goal. Use ${TRAINING_PLAN_POLICY.taperDistanceFraction * 100}% of the preceding build-level budget; the goal effort is separate.`;
    } else if (index > 0 && !canBuild) {
      reason = `There are fewer than ${TRAINING_PLAN_POLICY.minimumFullWeeksForBuild} full training weeks. Hold the starting budget instead of compressing a build cycle.`;
    } else if (index > 0 && (index + 1) % TRAINING_PLAN_POLICY.recoveryEveryWeeks === 0) {
      phase = "recovery";
      multiplier = buildLevel * TRAINING_PLAN_POLICY.recoveryDistanceFraction;
      returningFromRecovery = true;
      reason = `Recovery week: use ${TRAINING_PLAN_POLICY.recoveryDistanceFraction * 100}% of the preceding build-level budget while keeping the running frequency stable.`;
    } else if (index > 0) {
      phase = "build";
      buildWeekCount++;
      const considerQuality = goal.goalType === "time" &&
        baseline.runCount >= TRAINING_PLAN_POLICY.minimumRunsForQuality &&
        spanDays(baseline) === 7 &&
        index + 1 >= TRAINING_PLAN_POLICY.firstQualityWeek &&
        buildWeekCount % 2 === 0;
      if (returningFromRecovery) {
        returningFromRecovery = false;
        reason = "Return to the previous build-level budget after recovery, without adding another increase this week.";
      } else if (considerQuality) {
        qualityWorkoutType = qualityWeekCount % 2 === 0 ? "tempo" : "intervals";
        qualityWeekCount++;
        reason = `Hold the previous build-level distance while considering one ${qualityWorkoutType === "tempo" ? "tempo" : "interval"} session for your time goal. The workout builder will use easy running if the distance or spacing does not fit.`;
      } else {
        const nextLevel = Math.min(
          buildLevel * (1 + TRAINING_PLAN_POLICY.buildIncreaseFraction),
          1 + TRAINING_PLAN_POLICY.maximumIncreaseOverBaseline
        );
        reason = nextLevel > buildLevel
          ? `Increase the previous build-level distance by up to ${TRAINING_PLAN_POLICY.buildIncreaseFraction * 100}%, capped at ${TRAINING_PLAN_POLICY.maximumIncreaseOverBaseline * 100}% above the starting budget. Running frequency stays stable.`
          : "The draft distance cap has been reached. Hold the build-level budget rather than increasing it further.";
        buildLevel = nextLevel;
      }
      multiplier = buildLevel;
    }

    // The baseline already accounts for a partial week and fewer selected runs.
    // Apply the phase factor once; do not prorate the final week a second time.
    const totalDistanceMeters = Math.floor(baseline.totalDistanceMeters * multiplier);
    if (!Number.isSafeInteger(totalDistanceMeters) || totalDistanceMeters < baseline.runCount) {
      return { ok: false, error: `Week ${baseline.weekNumber}: the distance budget cannot be divided into valid whole-metre runs.` };
    }

    const partialNote = spanDays(baseline) < 7
      ? " The budget is also reduced for this partial calendar week."
      : "";
    const goalNote = ` This is the distance budget for your ${goalFocus}. PB-based pace guidance is estimated separately when available; finish-time feasibility is not assessed.`;
    targets.push({
      ...baseline,
      phase,
      qualityWorkoutType,
      totalDistanceMeters,
      explanation: reason + partialNote + goalNote,
    });
  }

  return { ok: true, data: targets };
}
