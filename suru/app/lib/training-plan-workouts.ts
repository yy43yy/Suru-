import type { PlannedRunningDate, PlannedTrainingWeek } from "./training-plan-schedule";
import type { WeeklyTrainingTarget } from "./training-plan-target";
import { summarizeWorkout, type WorkoutSummaryStep } from "./workout-summary";
import { TRAINING_PLAN_POLICY } from "./training-plan-policy";
import type { PaceRange } from "./training-plan-paces";

export type GeneratedWorkoutType = "easy" | "recovery" | "long_run" | "tempo" | "intervals";

export type PlannedWorkoutStep = Omit<WorkoutSummaryStep, "durationSeconds" | "distanceMeters"> & {
  durationSeconds: null;
  distanceMeters: number;
  targetPaceSecondsPerKm: number | null;
  paceRange: PaceRange | null;
  role: "warmup" | "main" | "recovery" | "cooldown";
  label: string;
  effort: "easy" | "tempo" | "interval";
};

export type PlannedWorkoutDraft = PlannedRunningDate & {
  name: string;
  workoutType: GeneratedWorkoutType;
  explanation: string;
  steps: PlannedWorkoutStep[];
};

function buildEvenWeekWorkouts(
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
  
    return dates.map<PlannedWorkoutDraft>((plannedDate, index) => ({
      ...plannedDate,
      name: "Easy run",
      workoutType: "easy",
      explanation: "An even share of this week's draft running distance.",
      steps: [
        {
          label: "Easy running",
          effort: "easy",
          role: "main",
          paceRange: null,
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

export function buildWeekWorkouts(
  target: WeeklyTrainingTarget,
  week: PlannedTrainingWeek
): PlannedWorkoutDraft[] {
  return buildTrainingPlanWorkouts([target], [week]);
}

// Keep the original entry point available for callers that only need week one.
export function buildFirstWeekWorkouts(
  target: WeeklyTrainingTarget,
  week: PlannedTrainingWeek
): PlannedWorkoutDraft[] {
  return buildWeekWorkouts(target, week);
}

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

function step(label: string, distanceMeters: number, effort: PlannedWorkoutStep["effort"] = "easy", role: PlannedWorkoutStep["role"] = "main"): PlannedWorkoutStep {
  return {
    label, distanceMeters, effort, durationSeconds: null,
    targetPaceSecondsPerKm: null, paceRange: null, role, repetitions: 1,
    recoverySeconds: null, restAfterSeconds: null,
  };
}

function structuredSteps(type: "tempo" | "intervals", meters: number): PlannedWorkoutStep[] | null {
  const policy = TRAINING_PLAN_POLICY;
  if (meters < policy.minimumQualityWorkoutMeters) return null;
  const roundDown = (value: number) =>
    Math.floor(value / policy.stepDistanceRoundingMeters) * policy.stepDistanceRoundingMeters;

  if (type === "tempo") {
    const work = Math.max(policy.minimumTempoWorkMeters,
      roundDown(Math.min(meters * policy.tempoWorkFraction, policy.maximumTempoWorkMeters)));
    const easyMeters = meters - work;
    if (easyMeters < policy.minimumWarmupCooldownMeters * 2) return null;
    const warmup = Math.floor(easyMeters / 2);
    return [
      step("Easy warm-up", warmup, "easy", "warmup"),
      step("Controlled tempo effort", work, "tempo"),
      step("Easy cool-down", easyMeters - warmup, "easy", "cooldown"),
    ];
  }

  const repetitions = policy.intervalRepetitions;
  const effortMeters = Math.min(policy.maximumIntervalEffortMeters,
    roundDown(meters * policy.intervalWorkFraction / repetitions));
  if (effortMeters < policy.minimumIntervalEffortMeters) return null;
  const recoveryMeters = roundDown(effortMeters / 2);
  const easyMeters = meters - effortMeters * repetitions - recoveryMeters * (repetitions - 1);
  if (recoveryMeters < 1 || easyMeters < policy.minimumWarmupCooldownMeters * 2) return null;

  const warmup = Math.floor(easyMeters / 2);
  const steps = [step("Easy warm-up", warmup, "easy", "warmup")];
  for (let index = 0; index < repetitions; index++) {
    steps.push(step(`Effort ${index + 1} of ${repetitions}`, effortMeters, "interval"));
    if (index < repetitions - 1) steps.push(step("Easy jog recovery", recoveryMeters, "easy", "recovery"));
  }
  steps.push(step("Easy cool-down", easyMeters - warmup, "easy", "cooldown"));
  return steps;
}

// Largest-remainder allocation keeps weighted shares exact in whole metres.
function allocateDistance(total: number, weights: number[]): number[] {
  if (!weights.length) return [];
  const weightSum = weights.reduce((sum, value) => sum + value, 0);
  const shares = weights.map((weight) => total * weight / weightSum);
  const distances = shares.map(Math.floor);
  const remaining = total - distances.reduce((sum, value) => sum + value, 0);
  const order = shares.map((share, index) => ({ index, remainder: share - distances[index] }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (let index = 0; index < remaining; index++) distances[order[index].index]++;
  return distances;
}

function conflictsWithDemandingRun(day: number, demandingDays: Set<number>): boolean {
  for (let offset = 0; offset < TRAINING_PLAN_POLICY.minimumDaysBetweenDemandingRuns; offset++) {
    if (demandingDays.has(day - offset) || demandingDays.has(day + offset)) return true;
  }
  return false;
}

const names: Record<GeneratedWorkoutType, string> = {
  easy: "Easy run", recovery: "Recovery run", long_run: "Long run",
  tempo: "Tempo run", intervals: "Intervals",
};

export function buildTrainingPlanWorkouts(
  targets: WeeklyTrainingTarget[],
  weeks: PlannedTrainingWeek[]
): PlannedWorkoutDraft[] {
  if (targets.length !== weeks.length) {
    throw new Error("Each scheduled week must have a matching workout budget.");
  }

  const plans = weeks.map((week, index) => {
    const target = targets[index];
    const initial = buildEvenWeekWorkouts(target, week);
    const roles: GeneratedWorkoutType[] = initial.map(() => target.phase === "recovery" ? "recovery" : "easy");
    return { target, week, initial, roles, distances: [] as number[], notes: [] as string[] };
  });
  const demandingDays = new Set<number>();

  // Reserve long runs first, including future weeks, so quality sessions cannot
  // be placed immediately before next week's long run across a calendar boundary.
  for (const plan of plans) {
    const { target, initial, roles, week } = plan;
    const fullWeek = dayNumber(week.endDate) - dayNumber(week.startDate) === 6;
    if (fullWeek && initial.length >= TRAINING_PLAN_POLICY.minimumRunsForLongRun &&
      (target.phase === "foundation" || target.phase === "build")) {
      const preferredIndex = initial.findIndex((entry) => entry.isPreferredLongRunDay);
      const choices = initial.map((_, index) => index).reverse();
      if (preferredIndex >= 0) choices.splice(choices.indexOf(preferredIndex), 1);
      if (preferredIndex >= 0) choices.unshift(preferredIndex);
      const chosen = choices.find((index) => !conflictsWithDemandingRun(dayNumber(initial[index].date), demandingDays));
      if (chosen !== undefined) {
        roles[chosen] = "long_run";
        demandingDays.add(dayNumber(initial[chosen].date));
        if (preferredIndex >= 0 && chosen !== preferredIndex) {
          plan.notes.push("The long run moved from the preferred day to preserve the draft session-spacing rule.");
        }
      } else {
        plan.notes.push("No long run was assigned because the selected dates did not fit the draft spacing rule.");
      }
    }
    plan.distances = allocateDistance(target.totalDistanceMeters,
      roles.map((role) => role === "long_run" ? TRAINING_PLAN_POLICY.longRunWeight : 1));
  }

  for (const plan of plans) {
    const type = plan.target.qualityWorkoutType;
    if (!type) continue;
    const fullWeek = dayNumber(plan.week.endDate) - dayNumber(plan.week.startDate) === 6;
    if (plan.target.phase !== "build" || !fullWeek ||
      plan.initial.length < TRAINING_PLAN_POLICY.minimumRunsForQuality) {
      plan.notes.push("The proposed quality session stays easy because this week does not meet the draft session-count or phase requirements.");
      continue;
    }
    const chosen = plan.initial.findIndex((entry, index) =>
      plan.roles[index] === "easy" &&
      !conflictsWithDemandingRun(dayNumber(entry.date), demandingDays) &&
      structuredSteps(type, plan.distances[index]) !== null);
    if (chosen >= 0) {
      plan.roles[chosen] = type;
      demandingDays.add(dayNumber(plan.initial[chosen].date));
    } else {
      plan.notes.push(`The proposed ${type === "tempo" ? "tempo" : "interval"} session stays easy because the selected dates or allotted distance could not fit the draft spacing and step requirements.`);
    }
  }

  const generatedDates = new Set<string>();
  return plans.flatMap((plan) => {
    const workouts = plan.initial.map<PlannedWorkoutDraft>((initial, index) => {
      const type = plan.roles[index];
      const meters = plan.distances[index];
      const steps = type === "tempo" || type === "intervals"
        ? structuredSteps(type, meters)
        : [step(type === "long_run" ? "Long easy running" : type === "recovery" ? "Recovery running" : "Easy running", meters)];
      if (!steps || steps.some((entry) => !Number.isSafeInteger(entry.distanceMeters) || entry.distanceMeters < 1 || entry.distanceMeters > 2147483647) ||
        summarizeWorkout(steps).distanceBasedMeters !== meters) {
        throw new Error(`Week ${plan.week.weekNumber}: generated steps must match the workout's whole-metre distance.`);
      }
      if (generatedDates.has(initial.date)) throw new Error("A running date cannot have more than one generated workout.");
      generatedDates.add(initial.date);

      const purpose = type === "long_run"
        ? "A modestly larger share of this week's distance, kept at easy effort. A personal longest-run limit has not been assessed."
        : type === "tempo"
          ? "Easy warm-up, one controlled tempo segment, and an easy cool-down."
          : type === "intervals"
            ? "Repeat efforts separated by easy jog recoveries, with an easy warm-up and cool-down."
            : type === "recovery"
              ? "Easy-effort running within the reduced recovery-week budget."
              : "Easy-effort running within this week's remaining distance budget.";
      return {
        ...initial, name: names[type], workoutType: type, steps,
        explanation: [purpose, ...plan.notes].join(" "),
      };
    });
    const total = workouts.reduce((sum, workout) => sum + summarizeWorkout(workout.steps).distanceBasedMeters, 0);
    if (total !== plan.target.totalDistanceMeters) {
      throw new Error(`Week ${plan.week.weekNumber}: workout distances must add up to the weekly budget.`);
    }
    return workouts;
  });
}
