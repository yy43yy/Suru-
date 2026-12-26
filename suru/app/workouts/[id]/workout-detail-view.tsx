import Link from "next/link";
import { formatPaceRange } from "@/app/lib/training-plan-paces";
import type { Workout } from "./workout-details";
import { formatDistance, formatDuration, formatPace, formatSavedDate, workoutTypes } from "../workout-display";
import styles from "./workout-detail-page.module.css";

function Arrow({ back = false }: { back?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={back ? "M19 12H5m6-6-6 6 6 6" : "M6 18 18 6M6 6h12v12"} /></svg>;
}

export function WorkoutDetailLoading() {
  return (
    <div className={styles.loading} role="status">
      <div className={styles.loadingHero} aria-hidden="true"><span /><span /><span /></div>
      <p>Getting your session ready…</p>
    </div>
  );
}

export function WorkoutDetailError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <section className={styles.errorState} aria-labelledby="workout-error-heading">
      <span className={styles.eyebrow}>SURU / WORKOUT LIBRARY</span>
      <h1 id="workout-error-heading">This session is out of reach.</h1>
      <p role="alert">{message}</p>
      <div className={styles.errorActions}><button type="button" onClick={onRetry}>Try again <Arrow /></button><Link href="/workouts">Back to the collection</Link></div>
    </section>
  );
}

function stepTarget(step: Workout["steps"][number]): string {
  return step.durationSeconds !== null
    ? formatDuration(step.durationSeconds)
    : step.distanceMeters !== null ? formatDistance(step.distanceMeters) : "No running target";
}

export default function WorkoutDetailView({ workout }: { workout: Workout }) {
  const type = workoutTypes.find(type => type.value === workout.workoutType);
  const { summary } = workout;
  const checkinHref = `/checkin?workoutId=${workout.id}${workout.scheduledDate ? `&date=${workout.scheduledDate}` : ""}`;

  return (
    <article className={styles.detail} data-type={workout.workoutType}>
      <header className={styles.hero}>
        <div className={styles.heroTop}><span><i aria-hidden="true" /> SURU TRAINING CLUB</span><span>YOUR SESSION, STEP BY STEP.</span></div>
        <div className={styles.heroContent}>
          <div className={styles.heroCopy}>
            <span className={styles.typeBadge}>{type?.label ?? workout.workoutType.replaceAll("_", " ")}</span>
            <h1>{workout.name}<span>.</span></h1>
            <p>{type?.description ?? "Your custom session"}</p>
            <a href="#session-steps" className={styles.heroLink}>Explore the session <span aria-hidden="true">↓</span></a>
          </div>
          <div className={styles.sessionStamp} aria-hidden="true">
            <svg viewBox="0 0 280 280" fill="none"><g stroke="currentColor" strokeWidth="1">{[0, 1, 2, 3].map(lane => <rect key={lane} x={22 + lane * 12} y={15 + lane * 12} width={236 - lane * 24} height={250 - lane * 24} rx={118 - lane * 12} transform="rotate(-25 140 140)" />)}<path d="M237 165 196 145" /></g><circle cx="236" cy="163" r="6" fill="#d9f56c" /></svg>
            <strong>{type?.code ?? "WK"}</strong>
          </div>
        </div>
        <div className={styles.heroBottom}><span>{workout.planName ? `FROM ${workout.planName}` : "PERSONAL WORKOUT TEMPLATE"}</span><span>{String(workout.steps.length).padStart(2, "0")} {workout.steps.length === 1 ? "STEP" : "STEPS"}{workout.createdAt && <> <span aria-hidden="true">/</span> SAVED {formatSavedDate(workout.createdAt).toUpperCase()}</>}</span></div>
      </header>

      {workout.planId && <p className={styles.summaryNote}><Link href={`/training-plans/${workout.planId}`}>← Back to {workout.planName}</Link></p>}
      {workout.explanation && <p className={styles.summaryNote}>{workout.explanation}</p>}
      <section className={styles.overview} aria-labelledby="workout-overview-heading">
        <div className={styles.sectionHeading}><div><p className={styles.sectionIndex}>01 / THE OVERVIEW</p><h2 id="workout-overview-heading">Know the session<span>.</span></h2></div><span className={styles.smallLabel}>ALL REPETITIONS INCLUDED</span></div>
        <dl className={styles.totals}>
          <div><dt>Distance-based running</dt><dd>{summary.distanceBasedMeters > 0 ? formatDistance(summary.distanceBasedMeters) : "—"}</dd><dd className={styles.totalHint}>{summary.distanceBasedMeters > 0 ? "From distance-based steps" : "No distance-based steps"}</dd></div>
          <div><dt>Time-based running</dt><dd>{summary.timeBasedSeconds > 0 ? formatDuration(summary.timeBasedSeconds) : "—"}</dd><dd className={styles.totalHint}>{summary.timeBasedSeconds > 0 ? "From time-based steps" : "No time-based steps"}</dd></div>
          <div><dt>Between-repetition recovery</dt><dd>{summary.recoverySeconds > 0 ? formatDuration(summary.recoverySeconds) : "—"}</dd><dd className={styles.totalHint}>{summary.recoverySeconds > 0 ? "Total between repetitions" : "None specified"}</dd></div>
          <div><dt>Rest after steps</dt><dd>{summary.restAfterSeconds > 0 ? formatDuration(summary.restAfterSeconds) : "—"}</dd><dd className={styles.totalHint}>{summary.restAfterSeconds > 0 ? "Once after each specified step" : "None specified"}</dd></div>
        </dl>
        <p className={styles.summaryNote}><span aria-hidden="true">↳</span> Running time covers time-based steps only. Distance-based efforts add running time that isn’t included above. Recovery and rest are separate.</p>
      </section>

      <section className={styles.session} id="session-steps" aria-labelledby="session-heading">
        <div className={styles.sectionHeading}><div><p className={styles.sectionIndex}>02 / THE SESSION PLAN</p><h2 id="session-heading">One step at a time<span>.</span></h2></div><span className={styles.smallLabel}>{String(workout.steps.length).padStart(2, "0")} {workout.steps.length === 1 ? "STEP" : "STEPS"} IN SEQUENCE</span></div>
        <div className={styles.sessionLayout}>
          <div>
            {workout.steps.length === 0 ? <p className={styles.noSteps}>No steps have been added to this workout yet.</p> : (
              <ol className={styles.steps}>
                {workout.steps.map((step, index) => (
                  <li key={step.id} id={`step-${step.id}`} className={styles.step}>
                    <span className={styles.stepNumber} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                    <div className={styles.stepBody}>
                      <div className={styles.stepHeading}><span className={styles.stepLabel}>STEP {String(index + 1).padStart(2, "0")} / RUN</span><span className={styles.repeatBadge}>{step.repetitions > 1 ? `REPEAT ${step.repetitions} TIMES` : "ONE EFFORT"}</span></div>
                      <h3>{stepTarget(step)}<span> run</span></h3>
                      {step.label && <p className={styles.targetNote}>{step.label}{step.effort ? ` · ${step.effort} effort` : ""}</p>}
                      <p className={styles.targetNote}>{step.repetitions > 1 ? "Target for each repetition" : "Running target for this step"}</p>
                      <dl className={styles.stepMetrics}>
                        <div><dt>Target pace</dt><dd>{step.paceRange ? formatPaceRange(step.paceRange) : step.targetPaceSecondsPerKm !== null ? formatPace(step.targetPaceSecondsPerKm) : "Not specified"}</dd></div>
                        {step.repetitions > 1 && <div><dt>Recovery between repetitions</dt><dd>{step.recoverySeconds !== null ? formatDuration(step.recoverySeconds) : "Not specified"}</dd></div>}
                      </dl>
                      {step.restAfterSeconds !== null && <div className={styles.rest}><span aria-hidden="true">↳</span><p><strong>Then rest {formatDuration(step.restAfterSeconds)}</strong><span>{step.repetitions > 1 ? `Once, after all ${step.repetitions} repetitions` : "Once, after this step"}</span></p></div>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {workout.steps.length > 0 && <div className={styles.finish}><span aria-hidden="true">✓</span><p>End of your session plan.</p><span className={styles.finishLine} aria-hidden="true" /></div>}
          </div>
          <aside className={styles.sidebar} aria-label="Session navigation">
            <div className={styles.sessionMap}><p className={styles.mapLabel}>YOUR SESSION MAP</p><ol>{workout.steps.map((step, index) => <li key={step.id}><a href={`#step-${step.id}`}><span>{String(index + 1).padStart(2, "0")}</span><div><strong>{step.repetitions > 1 ? `${step.repetitions} × ` : ""}{stepTarget(step)}</strong><small>{step.repetitions > 1 ? "Repeated efforts" : "Single effort"}</small></div><span aria-hidden="true">↗</span></a></li>)}</ol><p className={styles.mapNote}>Recovery is between repetitions. Rest after a step happens once.</p></div>
            <div className={styles.checkinPrompt}><span className={styles.sectionIndex}>BEFORE YOU HEAD OUT</span><h3>How are you feeling?</h3><p>Check in with your body and review the run you have in mind.</p><Link href={checkinHref}>Choose for daily check-in <Arrow /></Link></div>
          </aside>
        </div>
      </section>
      <div className={styles.bottomLinks}><Link href="/workouts"><Arrow back />Back to the collection</Link><Link href="/workouts/new">Create another workout <Arrow /></Link></div>
    </article>
  );
}
