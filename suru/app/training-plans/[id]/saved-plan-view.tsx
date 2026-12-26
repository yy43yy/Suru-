"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { SavedPlanDetail } from "@/app/lib/training-plan-store";
import { formatDistance, formatDuration, formatPace, formatSavedDate } from "@/app/workouts/workout-display";
import { formatPaceRange } from "@/app/lib/training-plan-paces";
import styles from "../training-plans.module.css";

export default function SavedPlanView({ id }: { id: string }) {
  const [plan, setPlan] = useState<SavedPlanDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError("");
      try {
        const response = await fetch(`/api/training-plans/${encodeURIComponent(id)}`, { signal: controller.signal, cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Unable to load this plan.");
        if (!controller.signal.aborted) setPlan(data.plan);
      } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load this plan."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    load(); return () => controller.abort();
  }, [id, reload]);
  if (loading) return <main className={styles.page}><p role="status">Loading your saved plan…</p></main>;
  if (error || !plan) return <main className={styles.page}><p role="alert">{error || "Plan not found."}</p><button onClick={() => setReload((value) => value + 1)}>Try again</button> <Link href="/training-plans">Back to plans</Link></main>;

  return <main className={styles.page}>
    <Link className={styles.back} href="/training-plans">← All saved plans</Link>
    <header className={styles.hero}>
      <p className={styles.eyebrow}>Suru running journal / Saved plan</p>
      <h1>{plan.name}</h1>
      <p>{formatSavedDate(plan.startDate)} → {formatSavedDate(plan.targetDate)}</p>
      <div className={styles.facts}><span>{plan.weekCount} weeks</span><span>{plan.workoutCount} workouts</span><span>{formatDistance(plan.totalDistanceMeters)} planned</span></div>
    </header>
    <div className={styles.notice}><p>This is your saved plan. Choose a workout to open daily check-in on its planned date; you can change the date there. Choosing does not log a completed run.</p><p>{plan.paceGuidance.explanation}</p></div>
    <div className={styles.weeks}>{plan.weeks.map((week) => <details key={week.id} className={styles.week} open={week.weekNumber === 1}>
      <summary><strong>Week {week.weekNumber}</strong><span className={styles.badge}>{week.phase}</span><span className={styles.weekMeta}>{formatSavedDate(week.startDate)} → {formatSavedDate(week.endDate)} · {formatDistance(week.totalDistanceMeters)} · {week.runCount} runs</span></summary>
      <p className={styles.explanation}>{week.explanation}</p>
      {!week.workouts.length && <p className={styles.explanation}>No workouts are scheduled for this week.</p>}
      {week.workouts.map((workout) => <article className={styles.workout} key={workout.id}>
        <div className={styles.workoutHeading}><div><time dateTime={workout.scheduledDate}>{formatSavedDate(workout.scheduledDate)}</time><h3>{workout.name}</h3></div><strong>{formatDistance(workout.summary.distanceBasedMeters)}</strong></div>
        <p className={styles.explanation}>{workout.explanation}</p>
        <details className={styles.steps}><summary>View {workout.steps.length} session steps</summary><ol>{workout.steps.map((step) => <li key={step.id}><span><strong>{step.label || `Step ${step.position}`}</strong><small>{step.effort ? `${step.effort} effort` : "Running"}</small></span><span>{step.distanceMeters !== null ? formatDistance(step.distanceMeters) : formatDuration(step.durationSeconds ?? 0)}<small>{step.paceRange ? formatPaceRange(step.paceRange) : step.targetPaceSecondsPerKm !== null ? formatPace(step.targetPaceSecondsPerKm) : "Effort only"}</small></span></li>)}</ol></details>
        <div className={styles.actions}>
          <Link className={styles.primary} href={`/checkin?workoutId=${workout.id}&date=${workout.scheduledDate}`}>Choose for check-in ↗</Link>
          <Link className={styles.secondary} href={`/workouts/${workout.id}`}>Workout details</Link>
        </div>
      </article>)}
    </details>)}</div>
  </main>;
}
