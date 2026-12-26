import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";
import { isValidDate } from "@/app/lib/date-validation";
import { validateTrainingPlanInput } from "@/app/lib/training-plan-validation";
import { generateTrainingPlan } from "@/app/lib/training-plan-generator";
import { trainingPlanFingerprint } from "@/app/lib/training-plan-fingerprint";
import { findPlanCreation, isUuid, listTrainingPlans, saveTrainingPlan } from "@/app/lib/training-plan-store";

export async function GET() {
  await connection();
  if (!process.env.DATABASE_URL) return Response.json({ error: "Database is not configured." }, { status: 500 });
  try { return Response.json({ plans: await listTrainingPlans(neon(process.env.DATABASE_URL)) }); }
  catch { return Response.json({ error: "Unable to load saved plans." }, { status: 500 }); }
}

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Provide valid JSON." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ error: "Provide a plan to save." }, { status: 400 });
  const value = body as Record<string, unknown>;
  const { creationKey, previewFingerprint, referenceDate } = value;
  const name = typeof value.name === "string" ? value.name.trim() : "";
  if (!name || name.length > 100 || !isUuid(creationKey) || !isValidDate(referenceDate) || typeof previewFingerprint !== "string" || !/^[0-9a-f]{64}$/.test(previewFingerprint)) {
    return Response.json({ error: "Provide a name of 1–100 characters and a valid generated preview." }, { status: 400 });
  }
  if (!process.env.DATABASE_URL) return Response.json({ error: "Database is not configured." }, { status: 500 });
  const sql = neon(process.env.DATABASE_URL);
  const existingResponse = (existing: { id: string; name: string; preview_fingerprint: string }) =>
    existing.name === name && existing.preview_fingerprint === previewFingerprint
      ? Response.json({ plan: { id: existing.id, name: existing.name }, alreadySaved: true })
      : Response.json({ error: "This save request was already used for a different plan. Generate a new preview." }, { status: 409 });
  try {
    const existing = await findPlanCreation(sql, creationKey);
    if (existing) return existingResponse(existing);
    const today = new Date().toISOString().slice(0, 10);
    if (referenceDate !== today) return Response.json({ error: "This preview is from a previous day. Generate it again before saving." }, { status: 409 });
    const input = validateTrainingPlanInput(value.input, today);
    if (!input.ok) return Response.json({ error: input.error }, { status: 400 });
    const generated = generateTrainingPlan(input.data, referenceDate);
    if (!generated.ok) return Response.json({ error: generated.error }, { status: 422 });
    if (trainingPlanFingerprint(generated.data) !== previewFingerprint) {
      return Response.json({ error: "The preview has changed. Generate and review it again before saving." }, { status: 409 });
    }
    const id = await saveTrainingPlan(sql, name, creationKey, previewFingerprint, generated.data);
    return Response.json({ plan: { id, name } }, { status: 201 });
  } catch {
    // A concurrent retry may have committed the same creation key first.
    try { const existing = await findPlanCreation(sql, creationKey); if (existing) return existingResponse(existing); } catch {}
    return Response.json({ error: "Unable to save the plan. No partial plan was saved; you can retry." }, { status: 500 });
  }
}
