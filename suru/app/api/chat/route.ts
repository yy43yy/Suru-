import OpenAI from "openai";
import { neon } from "@neondatabase/serverless";
import { loadCheckin } from "@/app/lib/checkin-loader";
import { loadWorkoutContext } from "@/app/lib/workout-context";
import { assessWorkout } from "@/app/lib/workout-assessment";
import { CHAT_INSTRUCTIONS } from "@/app/lib/chat-prompt";
import { CHAT_LIMITS } from "@/app/lib/chat-conversation";
import { loadRecentTraining } from "@/app/lib/recent-training";
import { validateChatRequest } from "@/app/lib/chat-validation";

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); }
  catch { return Response.json({ error: "Request body must contain valid JSON." }, { status: 400 }); }

  const validation = validateChatRequest(body);
  if (!validation.ok) return Response.json({ error: validation.error }, { status: 400 });
  const { date, message, history } = validation.data;
  const databaseUrl = process.env.DATABASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!databaseUrl) return Response.json({ error: "Database is not configured." }, { status: 500 });
  if (!apiKey) return Response.json({ error: "OpenAI API key is not configured." }, { status: 500 });

  let stage: "context" | "ai" = "context";
  try {
    const sql = neon(databaseUrl);
    const [checkin, recentTraining] = await Promise.all([
      loadCheckin(sql, date), loadRecentTraining(sql, date),
    ]);
    const plannedWorkout = await loadWorkoutContext(sql, checkin?.workoutId ?? null);
    const assessment = assessWorkout(checkin, plannedWorkout);
    const context = {
      date,
      // Form-completion requirements are UI states, not conversational advice.
      assessment: assessment.decision === "checkin_required" || assessment.decision === "workout_required"
        ? null : assessment,
      recentTraining,
      checkin: checkin ? {
        sleepHours: checkin.sleepHours,
        energy: checkin.energy,
        fatigue: checkin.fatigue,
        soreness: checkin.soreness,
        hrvStatus: checkin.hrvStatus,
      } : null,
      plannedWorkout: plannedWorkout ? {
        name: plannedWorkout.name,
        workoutType: plannedWorkout.workoutType,
        summary: plannedWorkout.summary,
      } : null,
    };
    stage = "ai";
    const client = new OpenAI({ apiKey, maxRetries: 0, timeout: 30_000 });
    const response = await client.responses.create({
      model: "gpt-5.4-nano",
      instructions: CHAT_INSTRUCTIONS,
      input: [...history, { role: "user", content: JSON.stringify({ context, question: message }) }],
      reasoning: { effort: "none" },
      max_output_tokens: CHAT_LIMITS.outputTokens,
      store: false,
    });
    const reply = response.output_text?.trim();
    if (response.status !== "completed" || !reply) {
      return Response.json({ error: "Suru could not finish that reply. Please try again." }, { status: 502 });
    }
    return Response.json({ date, checkin, assessment, reply });
  } catch {
    if (stage === "context") {
      return Response.json({
        error: "Suru couldn't connect to your running data. Please try again shortly.",
        code: "RUNNING_CONTEXT_UNAVAILABLE",
      }, { status: 503 });
    }
    return Response.json({
      error: "Your running data loaded, but the AI service couldn't reply. Please try again shortly.",
      code: "AI_UNAVAILABLE",
    }, { status: 502 });
  }
}
