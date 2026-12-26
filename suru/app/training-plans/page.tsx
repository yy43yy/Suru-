"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { SavedPlanSummary } from "@/app/lib/training-plan-store";
import { formatDistance, formatSavedDate } from "@/app/workouts/workout-display";
import styles from "./training-plans.module.css";

export default function TrainingPlansPage() {
  const [plans, setPlans] = useState<SavedPlanSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError("");
      try {
        const response = await fetch("/api/training-plans", { signal: controller.signal, cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Unable to load plans.");
        if (!controller.signal.aborted) setPlans(data.plans);
      } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load plans."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    load(); return () => controller.abort();
  }, [reload]);

  return <main className={styles.page}>
    <header className={styles.hero}>
      <p className={styles.eyebrow}>Suru running journal / Your plans</p>
      <h1>A little structure.<br /><em>Room to run.</em></h1>
      <p>Your saved plans, with every workout ready to revisit and choose.</p>
      <Link className={styles.primary} href="/training-plans/new">Create a training plan <span aria-hidden="true">↗</span></Link>
    </header>
    <section aria-labelledby="saved-plans-title" aria-busy={loading}>
      <div className={styles.heading}><h2 id="saved-plans-title">Your saved plans.</h2><span>{plans.length} saved</span></div>
      {loading ? <p role="status">Loading your plans…</p> : error ? <div className={styles.notice}><p role="alert">{error}</p><button onClick={() => setReload((value) => value + 1)}>Try again</button></div> : !plans.length ? <div className={styles.notice}><h3>Your next chapter starts here.</h3><p>Generate a preview, give it a name, and save it. Its workouts will be waiting here.</p><Link href="/training-plans/new">Build your first plan →</Link></div> :
        <div className={styles.planList}>{plans.map((plan) => <Link className={styles.planCard} href={`/training-plans/${plan.id}`} key={plan.id}>
          <span className={styles.eyebrow}>5 km plan · Saved {formatSavedDate(plan.createdAt)}</span>
          <h3>{plan.name}<span aria-hidden="true">↗</span></h3>
          <p>{formatSavedDate(plan.startDate)} → {formatSavedDate(plan.targetDate)}</p>
          <div className={styles.facts}><span>{plan.weekCount} weeks</span><span>{plan.workoutCount} workouts</span><span>{formatDistance(plan.totalDistanceMeters)} planned</span></div>
        </Link>)}</div>}
    </section>
  </main>;
}
