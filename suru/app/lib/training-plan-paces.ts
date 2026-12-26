import { isValidDate } from "./date-validation";
import type { PersonalBest, RunnerProfileInput } from "./training-plan-input";
import type { PlannedWorkoutDraft, PlannedWorkoutStep } from "./training-plan-workouts";

// These are transparent prototype bands, not individual physiological zones.
export const TRAINING_PACE_POLICY = {
  version: "pb-pace-bands-v1",
  maximumAgeDays: 180,
  racePredictionExponent: 1.07,
  roundingSeconds: 5,
  minimumEquivalentFiveKmSeconds: 600,
  maximumEquivalentFiveKmSeconds: 7200,
  maximumReferenceDisagreement: 0.2,
  bands: {
    easy: [1.25, 1.45],
    long_run: [1.3, 1.5],
    recovery: [1.4, 1.6],
    warmup: [1.35, 1.55],
    tempo: [1.08, 1.15],
    interval: [1, 1.05],
  },
} as const;

export type PaceRange = {
  fastSecondsPerKm: number;
  slowSecondsPerKm: number;
};

type PaceCategory = keyof typeof TRAINING_PACE_POLICY.bands;

export type PaceReference = {
  distanceKm: 5 | 10;
  timeSeconds: number;
  achievedOn: string | null;
  ageDays: number | null;
  equivalentFiveKmSeconds: number;
};

type PaceGuidanceBase = { policyVersion: string; explanation: string };
export type TrainingPaceGuidance = PaceGuidanceBase & (
  | { status: "estimated"; reference: PaceReference; ranges: Record<PaceCategory, PaceRange> }
  | { status: "unavailable"; reference: PaceReference | null; ranges: null }
);

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
const roundUp = (seconds: number) =>
  Math.ceil(seconds / TRAINING_PACE_POLICY.roundingSeconds) * TRAINING_PACE_POLICY.roundingSeconds;

function makeReference(distanceKm: 5 | 10, pb: PersonalBest | null, today: string): PaceReference | null {
  if (!pb || !Number.isSafeInteger(pb.timeSeconds) || pb.timeSeconds < 1) return null;
  const achievedOn = isValidDate(pb.achievedOn) ? pb.achievedOn : null;
  return {
    distanceKm,
    timeSeconds: pb.timeSeconds,
    achievedOn,
    ageDays: achievedOn === null ? null : dayNumber(today) - dayNumber(achievedOn),
    equivalentFiveKmSeconds: pb.timeSeconds * (5 / distanceKm) ** TRAINING_PACE_POLICY.racePredictionExponent,
  };
}

function supportedReference(reference: PaceReference): boolean {
  return reference.equivalentFiveKmSeconds >= TRAINING_PACE_POLICY.minimumEquivalentFiveKmSeconds &&
    reference.equivalentFiveKmSeconds <= TRAINING_PACE_POLICY.maximumEquivalentFiveKmSeconds;
}

export function getTrainingPaceGuidance(profile: RunnerProfileInput, today: string): TrainingPaceGuidance {
  const unavailable = (explanation: string, reference: PaceReference | null = null): TrainingPaceGuidance => ({
    status: "unavailable", ranges: null, reference, explanation,
    policyVersion: TRAINING_PACE_POLICY.version,
  });
  if (!isValidDate(today)) return unavailable("A valid reference date is needed to estimate paces.");

  const references = [makeReference(5, profile.fiveKmBest, today), makeReference(10, profile.tenKmBest, today)]
    .filter((entry): entry is PaceReference => entry !== null)
    .sort((a, b) => (a.ageDays ?? Infinity) - (b.ageDays ?? Infinity) || a.distanceKm - b.distanceKm);
  if (!references.length) {
    return unavailable("Add a dated 5 km or 10 km PB to estimate training paces. Workouts currently use effort guidance.");
  }

  const recent = references.filter((entry) => entry.ageDays !== null && entry.ageDays >= 0 &&
    entry.ageDays <= TRAINING_PACE_POLICY.maximumAgeDays);
  const eligible = recent.filter(supportedReference);
  if (!eligible.length) {
    const reference = references[0];
    if (recent.length) return unavailable("The entered PB is outside this prototype pace model's supported range. Check its minutes and seconds; workouts remain effort-based.", recent[0]);
    if (reference.ageDays === null) {
      return unavailable("Add the PB achievement date to use estimated paces. The plan still works with effort guidance.", reference);
    }
    return unavailable(`Use a PB achieved in the past ${TRAINING_PACE_POLICY.maximumAgeDays} days for pace estimates. The saved PB remains a historical reference; workouts stay effort-based.`, reference);
  }

  if (eligible.length > 1) {
    const times = eligible.map((entry) => entry.equivalentFiveKmSeconds);
    if (Math.max(...times) / Math.min(...times) - 1 > TRAINING_PACE_POLICY.maximumReferenceDisagreement) {
      return unavailable("Your recent 5 km and 10 km PBs imply substantially different paces. Check the times and dates; numeric pace targets are paused.", eligible[0]);
    }
  }

  const reference = eligible[0];
  const basePace = reference.equivalentFiveKmSeconds / 5;
  const makeRange = (category: PaceCategory): PaceRange => ({
    fastSecondsPerKm: roundUp(basePace * TRAINING_PACE_POLICY.bands[category][0]),
    slowSecondsPerKm: roundUp(basePace * TRAINING_PACE_POLICY.bands[category][1]),
  });
  return {
    status: "estimated",
    policyVersion: TRAINING_PACE_POLICY.version,
    reference,
    ranges: {
      easy: makeRange("easy"), long_run: makeRange("long_run"),
      recovery: makeRange("recovery"), warmup: makeRange("warmup"),
      tempo: makeRange("tempo"), interval: makeRange("interval"),
    },
    explanation: reference.distanceKm === 5
      ? "Estimated from your most recent eligible dated 5 km PB. These are draft training ranges, not a current fitness measurement or a finish-time prediction."
      : "Estimated from your most recent eligible dated 10 km PB using a Riegel-style 5 km conversion. Race conversion adds uncertainty; these are draft ranges, not a current fitness measurement.",
  };
}

function categoryForStep(workout: PlannedWorkoutDraft, step: PlannedWorkoutStep): PaceCategory {
  if (step.role === "warmup" || step.role === "cooldown") return "warmup";
  if (step.role === "recovery") return "recovery";
  if (step.effort === "tempo") return "tempo";
  if (step.effort === "interval") return "interval";
  if (workout.workoutType === "long_run") return "long_run";
  if (workout.workoutType === "recovery") return "recovery";
  return "easy";
}

export function applyWorkoutPaceTargets(
  workouts: PlannedWorkoutDraft[], guidance: TrainingPaceGuidance
): PlannedWorkoutDraft[] {
  return workouts.map((workout) => ({
    ...workout,
    explanation: `${workout.explanation} ${guidance.status === "estimated"
      ? "Pace ranges use the entered PB reference, not the goal time; effort and conditions still take priority."
      : guidance.explanation}`,
    steps: workout.steps.map((step) => {
      const range = guidance.status === "estimated" ? guidance.ranges[categoryForStep(workout, step)] : null;
      return {
        ...step,
        paceRange: range ? { ...range } : null,
        // A nominal midpoint keeps the existing single-target step field useful.
        // The UI displays the whole range rather than presenting it as exact fitness.
        targetPaceSecondsPerKm: range ? roundUp((range.fastSecondsPerKm + range.slowSecondsPerKm) / 2) : null,
      };
    }),
  }));
}

export function formatPaceRange(range: PaceRange): string {
  const format = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return range.fastSecondsPerKm === range.slowSecondsPerKm
    ? `${format(range.fastSecondsPerKm)} min/km`
    : `${format(range.fastSecondsPerKm)}–${format(range.slowSecondsPerKm)} min/km`;
}
