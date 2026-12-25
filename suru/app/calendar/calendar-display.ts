import { isValidDate } from "@/app/lib/date-validation";

export const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function isValidMonth(month: string): boolean {
  return isValidDate(`${month}-01`);
}

export function getCalendarDays(month: string): (number | null)[] {
  if (!isValidMonth(month)) return [];
  const firstDay = new Date(`${month}-01T00:00:00Z`);
  const lastDay = new Date(firstDay);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1);
  lastDay.setUTCDate(0);
  const offset = (firstDay.getUTCDay() + 6) % 7;
  const numberOfDays = lastDay.getUTCDate();
  const cellCount = Math.ceil((offset + numberOfDays) / 7) * 7;
  return Array.from({ length: cellCount }, (_, index) => {
    const day = index - offset + 1;
    return day >= 1 && day <= numberOfDays ? day : null;
  });
}

export function shiftMonth(month: string, amount: number): string | null {
  if (!isValidMonth(month)) return null;
  const result = new Date(`${month}-01T00:00:00Z`);
  result.setUTCMonth(result.getUTCMonth() + amount);
  if (result.getUTCFullYear() < 1 || result.getUTCFullYear() > 9999) return null;
  return result.toISOString().slice(0, 7);
}

export function shiftDay(date: string, amount: number): string | null {
  if (!isValidDate(date)) return null;
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + amount);
  if (result.getUTCFullYear() < 1 || result.getUTCFullYear() > 9999) return null;
  return result.toISOString().slice(0, 10);
}

export function monthLabel(month: string): string {
  if (!isValidMonth(month)) return "Choose your month.";
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));
}

export function dayParts(date: string) {
  const parsedDate = new Date(`${date}T00:00:00Z`);
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(parsedDate);
  return { weekday: part({ weekday: "long" }), day: part({ day: "numeric" }), month: part({ month: "long" }), shortMonth: part({ month: "short" }), year: date.slice(0, 4) };
}
