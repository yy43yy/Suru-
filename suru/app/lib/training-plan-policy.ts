// Versioned prototype defaults, not validated individual training prescriptions.
// See docs/training-plan-progression.md for the scope and source limitations.
export const TRAINING_PLAN_POLICY = {
  version: "distance-progression-v1",
  minimumFullWeeksForBuild: 4,
  buildIncreaseFraction: 0.05,
  maximumIncreaseOverBaseline: 0.2,
  recoveryEveryWeeks: 4,
  recoveryDistanceFraction: 0.8,
  taperLookbackDays: 7,
  taperDistanceFraction: 0.5,
} as const;
