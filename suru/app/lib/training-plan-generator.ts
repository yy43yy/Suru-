import type { TrainingPlanInput } from "./training-plan-input";
import { getTrainingPlanWindow } from "./training-plan-window";
import { getAvailableTrainingDates } from "./training-plan-dates";
import { buildTrainingPlanWeeks } from "./training-plan-weeks";
import { buildWeeklyTrainingTargets } from "./training-plan-target";
import { selectPlannedRunningDates } from "./training-plan-schedule";
import { buildTrainingPlanWorkouts } from "./training-plan-workouts";
import { getTrainingPaceGuidance, applyWorkoutPaceTargets } from "./training-plan-paces";
import { TRAINING_PLAN_POLICY } from "./training-plan-policy";

export function generateTrainingPlan(input: TrainingPlanInput, referenceDate: string) {
  try {
    const planningWindow = getTrainingPlanWindow(referenceDate, input.goal.targetDate);
    const availableTrainingDates = getAvailableTrainingDates(planningWindow, input.goal.availableDays);
    const availableWeeks = buildTrainingPlanWeeks(planningWindow, availableTrainingDates);
    const targets = buildWeeklyTrainingTargets(input.profile, input.goal, availableWeeks);
    if (!targets.ok) return targets;
    const weeklyTargets = targets.data;
    const weeks = selectPlannedRunningDates(availableWeeks, input.goal, weeklyTargets);
    const paceGuidance = getTrainingPaceGuidance(input.profile, referenceDate);
    const workouts = applyWorkoutPaceTargets(buildTrainingPlanWorkouts(weeklyTargets, weeks), paceGuidance);
    const firstWeekTarget = weeklyTargets[0];
    return { ok: true as const, data: {
      input, planningWindow, availableTrainingDates, weeks, weeklyTargets, workouts, paceGuidance,
      planningPolicyVersion: TRAINING_PLAN_POLICY.version,
      firstWeekTarget,
      firstWeekWorkouts: workouts.filter((workout) => workout.date >= firstWeekTarget.startDate && workout.date <= firstWeekTarget.endDate),
    } };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Unable to generate the plan." };
  }
}

export type GeneratedTrainingPlan = Extract<ReturnType<typeof generateTrainingPlan>, { ok: true }>["data"];
