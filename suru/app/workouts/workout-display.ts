export const workoutTypes = [
  { value: "recovery", label: "Recovery", code: "RC", description: "Space to reset" },
  { value: "easy", label: "Easy", code: "EZ", description: "Find your rhythm" },
  { value: "tempo", label: "Tempo", code: "TP", description: "A sustained effort" },
  { value: "intervals", label: "Intervals", code: "IN", description: "Work. Recover. Repeat." },
  { value: "long_run", label: "Long run", code: "LR", description: "Go a little further" },
];

export function formatPace(secondsPerKm: number): string {
  const minutes = Math.floor(secondsPerKm / 60);
  const seconds = secondsPerKm % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")} min/km`;
}

export function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} hr`);
  if (minutes > 0) parts.push(`${minutes} min`);
  if (seconds > 0) parts.push(`${seconds} sec`);
  return parts.join(" ") || "0 sec";
}

export function formatDistance(metres: number): string {
  return `${(metres / 1000).toLocaleString("en-GB", { maximumFractionDigits: 3 })} km`;
}

export function formatSavedDate(value?: string): string {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  }).format(date);
}
