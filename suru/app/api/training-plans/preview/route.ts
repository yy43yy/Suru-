import { validateTrainingPlanInput } from "@/app/lib/training-plan-validation";
import { getTrainingPlanWindow } from "@/app/lib/training-plan-window";
import { getAvailableTrainingDates } from "@/app/lib/training-plan-dates";
import { buildTrainingPlanWeeks } from "@/app/lib/training-plan-weeks";
import {
  selectPlannedRunningDates,
  type PlannedTrainingWeek,
} from "@/app/lib/training-plan-schedule";
import { buildWeeklyTrainingTargets } from "@/app/lib/training-plan-target";
import { TRAINING_PLAN_POLICY } from "@/app/lib/training-plan-policy";
import { applyWorkoutPaceTargets, getTrainingPaceGuidance } from "@/app/lib/training-plan-paces";
import {
  buildTrainingPlanWorkouts,
  type PlannedWorkoutDraft,
} from "@/app/lib/training-plan-workouts";

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Provide valid JSON." },
      { status: 400 }
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const result = validateTrainingPlanInput(body, today);

  if (!result.ok) {
    return Response.json(
      { error: result.error },
      { status: 400 }
    );
  }

  const planningWindow = getTrainingPlanWindow(
    today,
    result.data.goal.targetDate
  );

  const availableTrainingDates = getAvailableTrainingDates(
    planningWindow,
    result.data.goal.availableDays
  );

  const availableWeeks = buildTrainingPlanWeeks(
    planningWindow,
    availableTrainingDates
  );

  const targetsResult = buildWeeklyTrainingTargets(
    result.data.profile,
    result.data.goal,
    availableWeeks
  );
  
  if (!targetsResult.ok) {
    return Response.json(
      { error: targetsResult.error },
      { status: 422 }
    );
  }

  const weeklyTargets = targetsResult.data;
  const firstWeekTarget = weeklyTargets[0];
  const paceGuidance = getTrainingPaceGuidance(result.data.profile, today);
  let weeks: PlannedTrainingWeek[];
  let workouts: PlannedWorkoutDraft[];

  try {
    weeks = selectPlannedRunningDates(
      availableWeeks,
      result.data.goal,
      weeklyTargets
    );

    workouts = buildTrainingPlanWorkouts(
      weeklyTargets,
      weeks
    );
    workouts = applyWorkoutPaceTargets(workouts, paceGuidance);
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error
          ? error.message
          : "Unable to build the training plan preview.",
      },
      { status: 422 }
    );
  }
  
  // Retain the first-week response fields while clients adopt the full plan.
  const firstWeekWorkouts = workouts.filter(
    (workout) => workout.date >= firstWeekTarget.startDate && workout.date <= firstWeekTarget.endDate
  );

  return Response.json({
    input: result.data,
    planningWindow,
    availableTrainingDates,
    weeks,
    weeklyTargets,
    workouts,
    paceGuidance,
    planningPolicyVersion: TRAINING_PLAN_POLICY.version,
    firstWeekTarget,
    firstWeekWorkouts,
  });
}
