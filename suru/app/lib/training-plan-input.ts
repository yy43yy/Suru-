export type Weekday =
  | "mon"
  | "tue"
  | "wed"
  | "thu"
  | "fri"
  | "sat"
  | "sun";

export type PersonalBest = {
  timeSeconds: number;
  achievedOn: string | null;
};

export type RunnerProfileInput = {
  weeklyDistanceKm: number;
  runningDaysPerWeek: number;
  fiveKmBest: PersonalBest | null;
  tenKmBest: PersonalBest | null;
};

export type TrainingGoalInput = {
  distanceKm: 5;
  targetDate: string;
  availableDays: Weekday[];
  trainingDaysPerWeek: number;
  preferredLongRunDay: Weekday | null;
} & (
  | {
      goalType: "finish";
      targetTimeSeconds: null;
    }
  | {
      goalType: "time";
      targetTimeSeconds: number;
    }
);

export type TrainingPlanInput = {
  profile: RunnerProfileInput;
  goal: TrainingGoalInput;
};