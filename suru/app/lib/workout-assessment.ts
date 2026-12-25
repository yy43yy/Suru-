import type { WorkoutContext } from "./workout-context";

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

function missingInput(
    decision: "checkin_required" | "workout_required"
): WorkoutAssessment {
    return {
        decision,
        explanation: decision === "checkin_required"
            ? "You need to complete your daily check-in before proceeding with a workout."
            : "Choose a workout so Suru knows which session you’re considering.",
    };
}

function conditionConcerns(condition: CheckinCondition): string[] {
    const reasons: string[] = [];
    if (condition.fatigue === "high") reasons.push("You reported high fatigue");
    if (condition.energy === "low") reasons.push("You reported low energy");
    if (condition.soreness === "significant") reasons.push("You reported significant soreness");
    return reasons;
}

export function checkAssessmentRequirements(
    hasCheckin: boolean,
    workoutId:string | null
): WorkoutAssessment | null {
    if(!hasCheckin){
        return missingInput("checkin_required");
    }

    if(!workoutId){
        return missingInput("workout_required");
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

    const reasons = conditionConcerns(condition);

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

function formatRunningTime(totalSeconds: number): string {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const parts: string[] = [];
    if (hours > 0) parts.push(`${hours} hr`);
    if (minutes > 0) parts.push(`${minutes} min`);
    if (seconds > 0) parts.push(`${seconds} sec`);
    return parts.join(" ");
}

function describeWorkout(workout: WorkoutContext): string {
    const targets: string[] = [];
    if (workout.summary.distanceBasedMeters > 0) {
        const kilometres = (workout.summary.distanceBasedMeters / 1000)
            .toLocaleString("en-GB", { maximumFractionDigits: 3 });
        targets.push(`${kilometres} km in distance-based steps`);
    }
    if (workout.summary.timeBasedSeconds > 0) {
        targets.push(`${formatRunningTime(workout.summary.timeBasedSeconds)} in time-based steps`);
    }
    const type = workout.workoutType.replaceAll("_", " ");
    return `“${workout.name}” is labelled ${type} and prescribes ${targets.join(" and ")}.`;
}

/**
 * Shared entry point for assessments after loading or saving a check-in.
 * These are initial product heuristics, not a validated readiness model.
 * Workload totals describe prescribed targets; no volume threshold is inferred.
 */
export function assessWorkout(
    condition: CheckinCondition | null,
    workout: WorkoutContext | null
): WorkoutAssessment {
    if (condition === null) return missingInput("checkin_required");

    // Pain takes priority even when no workout has been selected yet.
    if (condition.soreness === "pain") return assessCondition(condition);

    if (workout === null) return missingInput("workout_required");

    if (
        workout.summary.stepCount < 1 ||
        (workout.summary.distanceBasedMeters <= 0 && workout.summary.timeBasedSeconds <= 0)
    ) {
        return {
            decision: "workout_required",
            explanation: "Choose a workout with at least one running step before requesting an assessment.",
        };
    }

    const reasons = conditionConcerns(condition);
    const needsExtraReview = ["tempo", "intervals", "long_run"].includes(workout.workoutType);
    const type = workout.workoutType.replaceAll("_", " ");

    if (condition.fatigue === "moderate" && needsExtraReview) {
        reasons.push(`You reported moderate fatigue before a workout labelled ${type}`);
    }

    const description = describeWorkout(workout);

    if (reasons.length > 0) {
        const suggestion = needsExtraReview
            ? "Consider an easier session or rest instead of completing the intended workout unchanged."
            : "Consider shortening the session, keeping the effort easy, or resting.";
        return {
            decision: "adjust",
            explanation: `${reasons.join(". ")}. ${description} ${suggestion}`,
        };
    }

    return {
        decision: "keep",
        explanation: `${description} No adjustment is suggested from your reported energy, fatigue, soreness, and this workout type.`,
    };
}
