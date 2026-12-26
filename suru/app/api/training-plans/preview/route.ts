import { validateTrainingPlanInput } from "@/app/lib/training-plan-validation";
import { getTrainingPlanWindow } from "@/app/lib/training-plan-window";
import { getAvailableTrainingDates } from "@/app/lib/training-plan-dates";
import { buildTrainingPlanWeeks } from "@/app/lib/training-plan-weeks";
import { selectPlannedRunningDates } from "@/app/lib/training-plan-schedule";
import { createFirstWeekTarget } from "@/app/lib/training-plan-target";
import {
  buildFirstWeekWorkouts,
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

  const targetResult = createFirstWeekTarget(
    result.data.profile,
    result.data.goal,
    availableWeeks[0]
  );
  
  if (!targetResult.ok) {
    return Response.json(
      { error: targetResult.error },
      { status: 422 }
    );
  }

  const weeks = selectPlannedRunningDates(
    availableWeeks,
    result.data.goal,
    targetResult.data.runCount
  );

  let firstWeekWorkouts: PlannedWorkoutDraft[];

  try {
    firstWeekWorkouts = buildFirstWeekWorkouts(
      targetResult.data,
      weeks[0]
    );
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error
          ? error.message
          : "Unable to build the first week's workouts.",
      },
      { status: 422 }
    );
  }
  
  return Response.json({
    input: result.data,
    planningWindow,
    availableTrainingDates,
    weeks,
    firstWeekTarget: targetResult.data,
    firstWeekWorkouts,
  });
}
