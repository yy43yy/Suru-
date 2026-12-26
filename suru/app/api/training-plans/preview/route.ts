import { validateTrainingPlanInput } from "@/app/lib/training-plan-validation";
import { generateTrainingPlan } from "@/app/lib/training-plan-generator";
import { trainingPlanFingerprint } from "@/app/lib/training-plan-fingerprint";

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); }
  catch { return Response.json({ error: "Provide valid JSON." }, { status: 400 }); }

  const today = new Date().toISOString().slice(0, 10);
  const input = validateTrainingPlanInput(body, today);
  if (!input.ok) return Response.json({ error: input.error }, { status: 400 });
  const result = generateTrainingPlan(input.data, today);
  if (!result.ok) return Response.json({ error: result.error }, { status: 422 });
  return Response.json({ ...result.data, previewFingerprint: trainingPlanFingerprint(result.data) });
}
