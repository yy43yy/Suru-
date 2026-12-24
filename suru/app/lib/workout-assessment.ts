export type WorkoutAssessment ={
    decision:
        | "checkin_required"
        | "workout_required"
        | "keep"
        | "adjust"
        | "rest";
    explanation: string;
};

export type CheckinCondition ={
    energy: "low" | "normal" | "high";
    fatigue: "low" | "moderate" | "high";
    soreness: "none" | "mild" | "significant" | "pain"; 
}

export function checkAssessmentRequirements(
    hasCheckin: boolean,
    workoutId:string | null
): WorkoutAssessment | null {
    if(!hasCheckin){
        return{
            decision: "checkin_required",
            explanation:
                "You need to complete your daily check-in before proceeding with a workout.",
        }
    }

    if(!workoutId){
        return{
            decision: "workout_required",
            explanation:
                "Choose a workout so Suru knows which session you’re considering.",
        }
    }
    return null;
}

export function assessCondition(
    condition: CheckinCondition
):WorkoutAssessment{
    if(condition.soreness =="pain"){
        return {
            decision: "rest",
            explanation:
                "You reported pain. Pause the planned run. Seek medical advice if the pain is severe, persistent, or worsening.",
        };
    }

    const reasons: string[] = [];

    if(condition.fatigue === "high"){
        reasons.push("You reported high fatigue");
    }

    if(condition.energy === "low"){
        reasons.push("You reported low energy");
    }
    if(condition.soreness === "significant"){
        reasons.push("You reported significant soreness");
    }

    if(reasons.length > 0){
        return {
            decision: "adjust",
            explanation: reasons.join(". ") + ". Consider a lighter session or rest rather than completing the intended workout unchanged.",
        };
    }

    return {
        decision: "keep",
        explanation:
            "No adjustment is suggested from the energy, fatigue, and soreness details you entered.",
    }
}