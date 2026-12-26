import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { loadHandler } from "./helpers/load-handler.mjs";

async function loadHelper(name) {
  const source = readFileSync(new URL(`../app/lib/${name}.ts`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}

const { selectPlannedRunningDates } = await loadHelper("training-plan-schedule");
const { getAvailableTrainingDates } = await loadHelper("training-plan-dates");
const { buildTrainingPlanWeeks } = await loadHelper("training-plan-weeks");
const { createFirstWeekTarget } = await loadHelper("training-plan-target");
const { getTrainingPlanWindow } = loadHandler("app/lib/training-plan-window.ts");
const { validateTrainingPlanInput } = loadHandler("app/lib/training-plan-validation.ts");
const weekdays = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const allDays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const dayMs = 86_400_000;

function dateEntry(date) {
  return { date, weekday: weekdays[new Date(`${date}T00:00:00Z`).getUTCDay()] };
}

function week(dates = allDays.map((_, index) => `2026-10-${12 + index}`), overrides = {}) {
  return {
    weekNumber: 1, startDate: "2026-10-12", endDate: "2026-10-18",
    availableDates: dates.map(dateEntry), ...overrides,
  };
}

function goal(trainingDaysPerWeek = 3, preferredLongRunDay = null) {
  return { trainingDaysPerWeek, preferredLongRunDay };
}

function selectedDates(result) {
  return result.flatMap((entry) => entry.plannedDates.map((date) => date.date));
}

test("no weeks produces no schedule", () => {
  assert.deepEqual(selectPlannedRunningDates([], goal()), []);
});

for (let frequency = 1; frequency <= 7; frequency++) {
  test(`a full week selects ${frequency} requested runs from seven slots`, () => {
    const [result] = selectPlannedRunningDates([week()], goal(frequency));
    assert.equal(result.plannedDates.length, frequency);
    assert.equal(result.runLimit, frequency);
    assert.equal(result.isPartialWeek, false);
    assert.equal(result.availableDates.length, 7);
  });
}

test("three runs are spread across the week with stable chronological ties", () => {
  const input = [week()];
  const result = selectPlannedRunningDates(input, goal());
  assert.deepEqual(selectedDates(result), ["2026-10-12", "2026-10-14", "2026-10-16"]);
  assert.deepEqual(selectPlannedRunningDates(input, goal()), result);
});

test("a preferred Sunday is included and identified, even with only one run", () => {
  const [result] = selectPlannedRunningDates([week()], goal(1, "sun"));
  assert.deepEqual(result.plannedDates, [{ ...dateEntry("2026-10-18"), isPreferredLongRunDay: true }]);
});

test("a missing preferred day does not create an unavailable date", () => {
  const [result] = selectPlannedRunningDates([week(["2026-10-13", "2026-10-15"])], goal(1, "sun"));
  assert.equal(result.plannedDates.length, 1);
  assert.equal(result.plannedDates[0].isPreferredLongRunDay, false);
  assert.ok(result.availableDates.some((entry) => entry.date === result.plannedDates[0].date));
});

test("a two-day partial week gets one run for a three-run weekly request", () => {
  const [result] = selectPlannedRunningDates([
    week(["2026-10-17", "2026-10-18"], { startDate: "2026-10-17" }),
  ], goal(3, "sun"));
  assert.equal(result.runLimit, 1);
  assert.equal(result.isPartialWeek, true);
  assert.deepEqual(selectedDates([result]), ["2026-10-18"]);
});

test("a three-day partial week rounds a three-run request up to two runs", () => {
  const [result] = selectPlannedRunningDates([
    week(["2026-10-12", "2026-10-13", "2026-10-14"], { endDate: "2026-10-14" }),
  ], goal());
  assert.equal(result.runLimit, 2);
  assert.deepEqual(selectedDates([result]), ["2026-10-12", "2026-10-14"]);
});

test("an empty week stays visible and scarce slots are not duplicated", () => {
  const result = selectPlannedRunningDates([week([]), week(["2026-10-19"], {
    weekNumber: 2, startDate: "2026-10-19", endDate: "2026-10-25",
  })], goal());
  assert.equal(result.length, 2);
  assert.equal(result[0].plannedDates.length, 0);
  assert.deepEqual(selectedDates(result), ["2026-10-19"]);
});

test("spacing considers the previous week's final run", () => {
  const result = selectPlannedRunningDates([
    week(["2026-10-18"]),
    week(["2026-10-19", "2026-10-20"], {
      weekNumber: 2, startDate: "2026-10-19", endDate: "2026-10-25",
    }),
  ], goal(1));
  assert.deepEqual(selectedDates(result), ["2026-10-18", "2026-10-20"]);
});

test("consecutive dates are retained when the requested count requires them", () => {
  const result = selectPlannedRunningDates([week(["2026-10-12", "2026-10-13", "2026-10-14"])], goal());
  assert.deepEqual(selectedDates(result), ["2026-10-12", "2026-10-13", "2026-10-14"]);
});

test("selection does not mutate or reorder the source weeks and dates", () => {
  const input = [week(["2026-10-18", "2026-10-12", "2026-10-14"])];
  const original = structuredClone(input);
  for (const entry of input[0].availableDates) Object.freeze(entry);
  Object.freeze(input[0].availableDates); Object.freeze(input[0]); Object.freeze(input);
  const result = selectPlannedRunningDates(input, goal(2));
  assert.deepEqual(input, original);
  assert.deepEqual(selectedDates(result), [...selectedDates(result)].sort());
});

test("all full-week availability combinations obey count, availability and preference", () => {
  for (let mask = 1; mask < 128; mask++) {
    const available = allDays.filter((_, index) => mask & (1 << index));
    const dates = allDays.flatMap((day, index) => available.includes(day) ? [`2026-10-${12 + index}`] : []);
    for (let frequency = 1; frequency <= available.length; frequency++) {
      for (const preferred of [null, ...available]) {
        const [result] = selectPlannedRunningDates([week(dates)], goal(frequency, preferred));
        assert.equal(result.plannedDates.length, frequency);
        const chosen = result.plannedDates.map((entry) => entry.date);
        assert.equal(new Set(chosen).size, chosen.length);
        assert.deepEqual(chosen, [...chosen].sort());
        assert.ok(chosen.every((date) => dates.includes(date)));
        assert.equal(result.plannedDates.filter((entry) => entry.isPreferredLongRunDay).length, preferred ? 1 : 0);
      }
    }
  }
});

test("production date and week helpers keep selected runs after today and before the goal", () => {
  const planningWindow = getTrainingPlanWindow("2026-12-30", "2027-01-14");
  const available = getAvailableTrainingDates(planningWindow, allDays);
  const weeks = buildTrainingPlanWeeks(planningWindow, available);
  const result = selectPlannedRunningDates(weeks, goal(3, "sun"));
  assert.equal(result.length, 2);
  assert.equal(result[0].startDate, "2027-01-04");
  assert.ok(selectedDates(result).every((date) => date >= planningWindow.startDate && date < planningWindow.targetDate));
  for (const entry of result) {
    const days = (Date.parse(entry.endDate) - Date.parse(entry.startDate)) / dayMs + 1;
    assert.equal(entry.plannedDates.length, Math.ceil(3 * days / 7));
  }
});

test("invalid weekly frequencies are rejected", () => {
  for (const value of [0, 8, -1, 1.5, NaN, Infinity]) {
    assert.throws(() => selectPlannedRunningDates([week()], goal(value)), /whole number/);
  }
});

for (const [today, expectedStart] of [
  ["2026-12-21", "2026-12-28"],
  ["2026-12-22", "2026-12-28"],
  ["2026-12-23", "2026-12-28"],
  ["2026-12-24", "2026-12-28"],
  ["2026-12-25", "2026-12-28"],
  ["2026-12-26", "2026-12-28"],
  ["2026-12-27", "2026-12-28"],
  ["2026-12-28", "2027-01-04"],
  ["2026-12-31", "2027-01-04"],
]) {
  test(`a plan created on ${today} starts on the following Monday ${expectedStart}`, () => {
    const window = getTrainingPlanWindow(today, "2027-02-01");
    assert.equal(window.referenceDate, today);
    assert.equal(window.startDate, expectedStart);
    const available = getAvailableTrainingDates(window, allDays);
    const [firstWeek] = buildTrainingPlanWeeks(window, available);
    assert.equal(firstWeek.startDate, expectedStart);
    assert.equal(firstWeek.availableDates.length, 7);
    assert.equal(new Date(firstWeek.startDate).getUTCDay(), 1);
    assert.equal(new Date(firstWeek.endDate).getUTCDay(), 0);
  });
}

test("the reported training window excludes the wait until Monday", () => {
  const window = getTrainingPlanWindow("2026-12-26", "2027-01-11");
  assert.equal(window.daysUntilGoal, 16);
  assert.equal(window.trainingDays, 14);
  assert.equal(window.fullWeeks, 2);
  assert.equal(window.extraDays, 0);
});

test("the goal can follow the first full week but cannot shorten it", () => {
  for (const goalDate of ["2026-12-27", "2026-12-28", "2027-01-01", "2027-01-03"]) {
    assert.throws(() => getTrainingPlanWindow("2026-12-26", goalDate), /full first week/);
  }
  const window = getTrainingPlanWindow("2026-12-26", "2027-01-04");
  const dates = getAvailableTrainingDates(window, allDays);
  assert.equal(dates.length, 7);
  assert.equal(dates[0].date, "2026-12-28");
  assert.equal(dates[6].date, "2027-01-03");
});

test("leap day is included in a full Monday-starting week", () => {
  const window = getTrainingPlanWindow("2028-02-27", "2028-03-06");
  const dates = getAvailableTrainingDates(window, allDays);
  const weeks = buildTrainingPlanWeeks(window, dates);
  assert.equal(window.startDate, "2028-02-28");
  assert.equal(weeks.length, 1);
  assert.equal(dates.length, 7);
  assert.ok(dates.some((date) => date.date === "2028-02-29"));
});

test("a full opening week uses the reported routine without a one-day reduction", () => {
  const window = getTrainingPlanWindow("2026-12-26", "2027-02-01");
  const dates = getAvailableTrainingDates(window, ["mon", "wed", "fri"]);
  const weeks = buildTrainingPlanWeeks(window, dates);
  const profile = { weeklyDistanceKm: 30, runningDaysPerWeek: 3, fiveKmBest: null, tenKmBest: null };
  const target = createFirstWeekTarget(profile, goal(3), weeks[0]);
  assert.equal(target.ok, true);
  assert.equal(target.data.totalDistanceMeters, 30_000);
  assert.equal(target.data.runCount, 3);
  const scheduled = selectPlannedRunningDates(weeks, goal(3), target.data.runCount);
  assert.equal(scheduled[0].isPartialWeek, false);
  assert.deepEqual(scheduled[0].plannedDates.map((date) => date.date), ["2026-12-28", "2026-12-30", "2027-01-01"]);
});

test("input validation returns a useful message for a goal before the full opening week ends", () => {
  const result = validateTrainingPlanInput({
    profile: { weeklyDistanceKm: 30, runningDaysPerWeek: 3 },
    goal: {
      distanceKm: 5, goalType: "finish", targetDate: "2027-01-03",
      availableDays: ["mon", "wed", "fri"], trainingDaysPerWeek: 3,
    },
  }, "2026-12-26");
  assert.equal(result.ok, false);
  assert.match(result.error, /2026-12-28/);
  assert.match(result.error, /2027-01-04/);
});
