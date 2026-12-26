
//Calculate how many time user have before target he set 
//return window object

import { isValidDate } from "./date-validation";

export type TrainingPlanWindow = {
  referenceDate: string;
  targetDate: string;
  daysUntilGoal: number;
  fullWeeks: number;
  extraDays: number;
};

export function getTrainingPlanWindow(
  today: string,
  targetDate: string
): TrainingPlanWindow {
  if (
    !isValidDate(today) ||
    !isValidDate(targetDate) ||
    targetDate <= today
  ) {
    throw new Error("Provide valid dates with a target after today.");
  }

  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const targetMs = Date.parse(`${targetDate}T00:00:00Z`);

  const millisecondsPerDay = 24 * 60 * 60 * 1000;
  const daysUntilGoal = (targetMs - todayMs) / millisecondsPerDay;

  return {
    referenceDate: today,
    targetDate,
    daysUntilGoal,
    fullWeeks: Math.floor(daysUntilGoal / 7),
    extraDays: daysUntilGoal % 7,
  };
}