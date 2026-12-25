import OpenAI from "openai";
import { neon } from "@neondatabase/serverless";
import { loadCheckin } from "@/app/lib/checkin-loader";
import { loadWorkoutContext } from "@/app/lib/workout-context";
import { assessWorkout } from "@/app/lib/workout-assessment";
import { CHAT_INSTRUCTIONS } from "@/app/lib/chat-prompt";
import { loadRecentTraining } from "@/app/lib/recent-training";
import { validateChatRequest } from "@/app/lib/chat-validation";



export async function POST (request: Request){
    let body: unknown;
    
    try{
        body = await request.json();
    }catch{
        return Response.json(
            { error: "Request body must contain valid JSON." },
            { status: 400 }
        );
    }
    const validation = validateChatRequest(body);

    if (!validation.ok) {
    return Response.json(
        { error: validation.error },
        { status: 400 }
    );
    }

    const { date, message, history } = validation.data;

    const apiKey = process.env.OPENAI_API_KEY;


//LOAD DB to get daily checkin data for the date provided, if any. This will be used to provide context to the AI for its response.
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
    return Response.json(
        { error: "Database is not configured." },
        { status: 500 }
    );
    }


    if(!apiKey){
        return Response.json(
            { error: "OpenAI API key is not configured." },
            { status: 500 }
        );
    }

    try{
        //GET CHECKIN DATA FOR THE DATE PROVIDED
        const sql = neon(databaseUrl);

        const checkin = await loadCheckin(sql, date);

        if (!checkin) {
        return Response.json({
            date,
            checkin: null,
            reply: "Please complete your check-in for this date first.",
        });
        }

        // workout
        const plannedWorkout = await loadWorkoutContext(
            sql,
            checkin.workoutId
          );

        //assessment
        const assessment = assessWorkout(checkin, plannedWorkout);
        

        //7 days history
        
        const recentTraining = await loadRecentTraining(sql, date);

        //check in
        const context = {
            date,
            assessment,
            recentTraining,
            checkin: {
              sleepHours: checkin.sleepHours,
              energy: checkin.energy,
              fatigue: checkin.fatigue,
              soreness: checkin.soreness,
              hrvStatus: checkin.hrvStatus,
            },

            plannedWorkout: plannedWorkout
            ? {
                name: plannedWorkout.name,
                workoutType: plannedWorkout.workoutType,
                summary: plannedWorkout.summary,
              }
            : null,
        };
        
        //AGENT SETUP
        const client = new OpenAI({
            apiKey,
            maxRetries:0,
            timeout: 30_000,
        });

        const response = await client.responses.create({
            model: "gpt-5.4-nano",
            instructions: CHAT_INSTRUCTIONS,
            input: [
                ...history,
                {
                  role: "user",
                  content: JSON.stringify({
                    context,
                    question: message,
                  }),
                },
              ],
            reasoning: { effort: "none" },
            max_output_tokens: 80,
            store: false,
          });

    const reply = response.output_text?.trim();
    
    if(response.status !== "completed" || !reply){
        return Response.json(
            { error: "The AI could not complete its reply. Try a shorter question." },
            { status: 502}
        );
    }

    return Response.json({ date,checkin,assessment, reply });

} catch {
    return Response.json(
      { error: "Unable to load your check-in or generate a reply." },
      { status: 502 }
    );
}
}