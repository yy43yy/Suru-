"use client";

import { useEffect, useState } from "react";
import styles from "./page.module.css";

type TrainingRun = {
  id: string;
  date: string;
  distanceKm: number;
  durationMinutes: number;
  effort: number | null;
  createdAt: string;
};

type WeeklySummary = {
  weekStart: string;
  totalDistanceKm: number;
  weeks: {
    weekStart: string;
    weekEnd: string;
    distanceKm: number;
  }[];
};

function readSavedRuns(): TrainingRun[] {
  const saved = localStorage.getItem("suru-training-runs");
  if (saved === null) return [];
  const parsed: unknown = JSON.parse(saved);
  if (!Array.isArray(parsed) || !parsed.every((run): run is TrainingRun =>
    typeof run === "object" && run !== null && typeof run.id === "string" &&
    typeof run.date === "string" && typeof run.distance === "number" &&
    Number.isFinite(run.distance) && run.distance > 0 &&
    typeof run.duration === "number" && Number.isFinite(run.duration) && run.duration > 0
  )) throw new Error("Saved runs could not be read. Your saved data has not been changed.");
  return parsed;
}

export default function TrainingLog() {
  const [runs, setRuns] = useState<TrainingRun[]>([]);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [weekly, setWeekly] = useState<WeeklySummary | null>(null);
  const [weeklyError, setWeeklyError] = useState("");
  
  
  async function saveRun(formData: FormData) {
    if (isLoading || isSaving) return false;
  
    setIsSaving(true);
  
    try {
      const effortValue = String(formData.get("effort") ?? "").trim();
      const response = await fetch("/api/trainings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          date: String(formData.get("date")),
          distanceKm: Number(formData.get("distance")),
          durationMinutes: Number(formData.get("duration")),
          effort: effortValue === "" ? null : Number(effortValue),
        }),
      });
  
      const data = await response.json();
  
      if (!response.ok) {
        throw new Error(data.error || "Unable to save training.");
      }
  
      setRuns((previousRuns) =>
        [data.training, ...previousRuns]
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, 100)
      );
  
      setMessage("Run saved.");
      return true;
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to save training."
      );
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  // Browser storage is unavailable during server rendering. Read it once after mounting.
  /* eslint-disable react-hooks/set-state-in-effect -- One-time hydration from browser storage. */
  useEffect(() => {
    let active = true;
  
    async function loadRuns() {
      try {
        const response = await fetch("/api/trainings");
  
        if (!response.ok) {
          throw new Error("Unable to load training records.");
        }
  
        const data = await response.json();
  
        if (active) {
          setRuns(data.trainings);
        }
      } catch {
        if (active) {
          setMessage("Unable to load training records. Please refresh to retry.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }
  
    loadRuns();
  
    return () => {
      active = false;
    };
  }, []);


  useEffect(() => {
    let active = true;
  
    async function loadWeeklyDistance() {
      try {
        const monday = new Date();
        const daysSinceMonday = (monday.getDay() + 6) % 7;
  
        monday.setDate(monday.getDate() - daysSinceMonday);
  
        const weekStart = [
          monday.getFullYear(),
          String(monday.getMonth() + 1).padStart(2, "0"),
          String(monday.getDate()).padStart(2, "0"),
        ].join("-");
  
        const response = await fetch(
          `/api/trainings/weekly?weekStart=${weekStart}`
        );
  
        if (!response.ok) {
          throw new Error("Unable to load weekly distance.");
        }
  
        const data: WeeklySummary = await response.json();
  
        if (active) {
          setWeekly(data);
          setWeeklyError("");
        }
      } catch {
        if (active) {
          setWeeklyError("Unable to load weekly distance.");
        }
      }
    }
  
    loadWeeklyDistance();
  
    return () => {
      active = false;
    };
  }, [runs]);
  /* eslint-enable react-hooks/set-state-in-effect */

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brand}>suru<span>●</span></div>
        <span>Your training journal</span>
      </header>

      <section className={styles.intro}>
        <p>ONE RUN AT A TIME</p>
        <h1>Training log</h1>
        <span>Record your run. Keep it simple.</span>
      </section>

      <section
  className={styles.history}
  aria-labelledby="weekly-distance-title"
>
  <div className={styles.listHeading}>
    <h2 id="weekly-distance-title">Weekly distance</h2>
  </div>

  {weeklyError ? (
    <p role="alert">{weeklyError}</p>
  ) : weekly ? (
    <>
      <p>Last 10 weeks, including this week. Oldest first.</p>

      <ul className={styles.runList}>
        {weekly.weeks.map((week) => (
          <li key={week.weekStart}>
            <span>
              <time dateTime={week.weekStart}>
                {week.weekStart}
              </time>
              {" – "}
              <time dateTime={week.weekEnd}>
                {week.weekEnd}
              </time>
            </span>

            <strong>
              {week.distanceKm} <span>km</span>
            </strong>
          </li>
        ))}
      </ul>
    </>
  ) : (
    <p>Loading weekly distance…</p>
  )}
</section>
      <form
  className={styles.form}
  onSubmit={async (event) => {
    event.preventDefault();
    const form = event.currentTarget;

    if (await saveRun(new FormData(form))) {
      form.reset();
    }
  }}
>
        <label htmlFor="date">Run date
          <input id="date" name="date" type="date" required />
        </label>
        <div className={styles.fields}>
          <label htmlFor="distance">Distance (km)
            <input id="distance" name="distance" type="number" min="0.01" step="0.01" placeholder="e.g. 5.00" required />
          </label>
          <label htmlFor="duration">Duration (minutes)
            <input id="duration" name="duration" type="number" min="1" step="0.1" placeholder="e.g. 30" required />
          </label>
        </div>
        <label htmlFor="effort">
  Effort (1–10, optional)
  <input
    id="effort"
    name="effort"
    type="number"
    min="1"
    max="10"
    step="1"
    placeholder="1 = very easy, 10 = maximum effort"
  />
</label>
        <button
  type="submit"
  className={styles.saveButton}
  disabled={isLoading || isSaving}
>
  {isSaving ? "Saving…" : "Save run"}
</button>
      </form>

      <p className={styles.message} role="status" aria-live="polite">{message}</p>

      <section className={styles.history} aria-labelledby="logged-runs-title">
        <div className={styles.listHeading}>
          <h2 id="logged-runs-title">Logged runs</h2>
        </div>
        {runs.length === 0 ? <p className={styles.empty}>Your runs will appear here. Add a run to get started.</p> : (
          <ul className={styles.runList}>
            {runs.map(run => (
              <li key={run.id}>
                <time dateTime={run.date}>{run.date}</time>
                <div><strong>{run.distanceKm} <span>km</span></strong><span>{run.durationMinutes} minutes</span> <span>
  Effort:{" "}
  {run.effort === null ? "Not recorded" : `${run.effort}/10`}
</span></div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <footer className={styles.footer}>
  Your runs are saved to your database.
</footer>
    </main>
  );
}
