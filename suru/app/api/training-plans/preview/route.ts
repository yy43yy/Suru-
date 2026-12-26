import { validateTrainingPlanInput } from "@/app/lib/training-plan-validation";
import { getTrainingPlanWindow } from "@/app/lib/training-plan-window";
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
  
  return Response.json({
    input: result.data,
    planningWindow,
  });
}