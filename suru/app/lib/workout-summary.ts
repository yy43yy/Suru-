export type WorkoutSummaryStep = {
    durationSeconds: number | null;
    distanceMeters: number | null;
    repetitions: number;
    recoverySeconds: number | null;
    restAfterSeconds: number | null;
  };
  
  export type WorkoutSummary = {
    stepCount: number;
    distanceBasedMeters: number;
    timeBasedSeconds: number;
    recoverySeconds: number;
    restAfterSeconds: number;
  };
  
  export function summarizeWorkout(
    steps: WorkoutSummaryStep[]
  ): WorkoutSummary {
    const summary: WorkoutSummary = {
      stepCount: steps.length,
      distanceBasedMeters: 0,
      timeBasedSeconds: 0,
      recoverySeconds: 0,
      restAfterSeconds: 0,
    };
  
    for (const step of steps) {
      summary.distanceBasedMeters +=
        (step.distanceMeters ?? 0) * step.repetitions;
  
      summary.timeBasedSeconds +=
        (step.durationSeconds ?? 0) * step.repetitions;
  
      summary.recoverySeconds +=
        (step.recoverySeconds ?? 0) * (step.repetitions - 1);
  
      summary.restAfterSeconds +=
        step.restAfterSeconds ?? 0;
    }
  
    if (!Object.values(summary).every(Number.isSafeInteger)) {
      throw new RangeError(
        "Workout totals are too large to calculate accurately."
      );
    }
  
    return summary;
  }