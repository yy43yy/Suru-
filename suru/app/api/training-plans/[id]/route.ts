import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";
import { isUuid, loadTrainingPlan } from "@/app/lib/training-plan-store";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!isUuid(id)) return Response.json({ error: "Invalid plan ID." }, { status: 400 });
  if (!process.env.DATABASE_URL) return Response.json({ error: "Database is not configured." }, { status: 500 });
  try {
    const plan = await loadTrainingPlan(neon(process.env.DATABASE_URL), id);
    return plan ? Response.json({ plan }) : Response.json({ error: "Plan not found." }, { status: 404 });
  } catch { return Response.json({ error: "Unable to load this saved plan." }, { status: 500 }); }
}
