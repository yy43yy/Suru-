"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatDistance, formatDuration, formatPace } from "@/app/workouts/workout-display";
import { CalendarArrow } from "../calendar-header";
import styles from "../calendar.module.css";

type Training = {
  id: string;
  date: string;
  distanceKm: number;
  durationMinutes: number;
  effort: number | null;
};

export default function DayTrainings({ date }: { date: string }) {
  const [trainings, setTrainings] = useState<Training[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function loadTrainings() {
      setIsLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/trainings?date=${encodeURIComponent(date)}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error ?? "Unable to load training.");
        if (!Array.isArray(data?.trainings)) throw new Error("Unexpected training response.");
        if (!controller.signal.aborted) setTrainings(data.trainings);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load training.");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }
    loadTrainings();
    return () => controller.abort();
  }, [date, reload]);

  if (isLoading) return <div className={styles.loading} role="status"><span className={styles.loader} />Loading your runs…</div>;
  if (error) return <section className={styles.statePanel} aria-labelledby="training-error-heading"><span className={styles.stateMark} aria-hidden="true">!</span><p className={styles.sectionIndex}>YOUR RUNNING JOURNAL</p><h2 id="training-error-heading">We couldn’t open this day.</h2><p role="alert">{error}</p><button type="button" className={styles.textButton} onClick={() => setReload(value => value + 1)}>Try again <CalendarArrow /></button></section>;
  if (trainings.length === 0) return <section className={styles.statePanel} aria-labelledby="empty-day-heading"><span className={styles.stateMark} aria-hidden="true">—</span><p className={styles.sectionIndex}>AN OPEN PAGE IN YOUR JOURNAL</p><h2 id="empty-day-heading">Nothing logged here yet.</h2><p>No runs logged for this day.<br />Have a run to add? Save it from your training log.</p><Link href="/" className={styles.textButton}>Open training log <CalendarArrow /></Link></section>;

  const totalDistanceKm = trainings.reduce((sum, training) => sum + training.distanceKm, 0);
  const totalSeconds = trainings.reduce((sum, training) => sum + Math.round(training.durationMinutes * 60), 0);

  return (
    <>
      <section className={styles.dayOverview} aria-labelledby="day-totals-heading">
        <div className={styles.sectionHeading}><div><p className={styles.sectionIndex}>01 / THE DAY AT A GLANCE</p><h2 id="day-totals-heading">Your day, in numbers<span>.</span></h2></div><span className={styles.smallLabel}>FROM YOUR LOGGED RUNS</span></div>
        <dl className={styles.dayTotals}>
          <div><dt>Runs logged</dt><dd>{String(trainings.length).padStart(2, "0")}</dd></div>
          <div><dt>Total distance</dt><dd>{formatDistance(totalDistanceKm * 1000)}</dd></div>
          <div><dt>Logged duration</dt><dd>{formatDuration(totalSeconds)}</dd></div>
        </dl>
      </section>
      <section className={styles.runsSection} aria-labelledby="logged-runs-heading">
        <div className={styles.sectionHeading}><div><p className={styles.sectionIndex}>02 / THE INDIVIDUAL EFFORTS</p><h2 id="logged-runs-heading">The runs behind it<span>.</span></h2></div><span className={styles.smallLabel}>{String(trainings.length).padStart(2, "0")} LOGGED {trainings.length === 1 ? "RUN" : "RUNS"}</span></div>
        <ul className={styles.runList}>
          {trainings.map((training, index) => {
            const durationSeconds = Math.round(training.durationMinutes * 60);
            const pace = training.distanceKm > 0 ? formatPace(Math.round(durationSeconds / training.distanceKm)) : "Not available";
            return (
              <li key={training.id}>
                <article className={styles.runRow} aria-labelledby={`run-${training.id}`}>
                  <div className={styles.runIdentity}><span className={styles.runStamp} aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><path d="M10 34c0-17 28-3 28-20M10 34l5-1m23-19-5 1" /><circle cx="12" cy="13" r="2" /><circle cx="36" cy="35" r="2" /></svg><span>{String(index + 1).padStart(2, "0")}</span></span><div><span className={styles.runLabel}>LOGGED RUN / {String(index + 1).padStart(2, "0")}</span><h3 id={`run-${training.id}`}>{formatDistance(training.distanceKm * 1000)}<span> run</span></h3></div></div>
                  <dl className={styles.runMetrics}>
                    <div><dt>Duration</dt><dd>{formatDuration(durationSeconds)}</dd></div>
                    <div><dt>Average pace</dt><dd>{pace}</dd></div>
                    <div><dt>Recorded effort</dt><dd>{training.effort === null ? "Not recorded" : <>{training.effort}<span className={styles.effortScale}> / 10</span></>}</dd>{training.effort !== null && <span className={styles.effortDots} aria-hidden="true">{Array.from({ length: 10 }, (_, index) => <i key={index} data-filled={index < (training.effort ?? 0)} />)}</span>}</div>
                  </dl>
                </article>
              </li>
            );
          })}
        </ul>
        <p className={styles.paceNote}><span aria-hidden="true">↳</span>Average pace is calculated from each run’s logged distance and duration.</p>
      </section>
    </>
  );
}
