
//Calculate how many time user have before target he set 
//return window object

import { isValidDate } from "./date-validation";

export type TrainingPlanWindow = {
  referenceDate: string;
  startDate: string;
  targetDate: string;
  daysUntilGoal: number;
  trainingDays: number;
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

  // Always the following Monday: when today is Monday, start seven days later.
  const daysToMonday = (8 - new Date(todayMs).getUTCDay()) % 7 || 7;
  const startMs = todayMs + daysToMonday * millisecondsPerDay;
  const startDate = new Date(startMs).toISOString().slice(0, 10);
  const earliestGoalDate = new Date(
    startMs + 7 * millisecondsPerDay
  ).toISOString().slice(0, 10);

  if (!isValidDate(startDate) || !isValidDate(earliestGoalDate)) {
    throw new Error("Not enough supported calendar dates for a full first week.");
  }

  // The goal date stays separate, so it must follow a full Monday–Sunday week.
  const trainingDays = (targetMs - startMs) / millisecondsPerDay;
  if (trainingDays > 364) {
    throw new Error("This version supports plans up to 52 training weeks. Choose an earlier goal date.");
  }
  if (trainingDays < 7) {
    throw new Error(
      `Plans start on ${startDate}. Choose a goal date on or after ${earliestGoalDate} to allow a full first week.`
    );
  }

  return {
    referenceDate: today,
    startDate,
    targetDate,
    daysUntilGoal,
    trainingDays,
    fullWeeks: Math.floor(trainingDays / 7),
    extraDays: trainingDays % 7,
  };
}
