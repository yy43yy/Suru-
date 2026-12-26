"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { isValidDate } from "../lib/date-validation";
import Link from "next/link";
import WorkoutDetails from "../workouts/[id]/workout-details";
import type { WorkoutAssessment } from "../lib/workout-assessment";
import { validateCheckinReadings, formatHrvStatus, HRV_STATUS_LABELS, type CheckinReadings } from "../lib/checkin-readings";
import styles from "./checkin.module.css";

type Checkin = CheckinReadings & {
    date: string;
    sleepHours: number | null;
    energy: string;
    fatigue: string;
    soreness: string;
    workoutId: string | null;
  };
  
  type RecentTraining = {
    startDate: string;
    endDate: string;
    runCount: number;
    totalDistanceKm: number;
  };


type WorkoutOption = {
    id:string;
    name:string;
    scheduledDate?: string | null;
    planName?: string | null;
}

const assessmentTitles: Record<WorkoutAssessment["decision"], string> = {
    checkin_required: "Complete your check-in",
    workout_required: "Choose a workout",
    keep: "No adjustment suggested",
    adjust: "Consider adjusting your workout",
    rest: "Pause your planned run",
  };

type ReadingFormValues = Record<keyof CheckinReadings, string>;

const emptyReadings: ReadingFormValues = {
  hrvMs: "", hrvStatus: "", hrvMetric: "", restingHrBpm: "", measurementSource: "",
};

function readingsToForm(checkin: CheckinReadings | null): ReadingFormValues {
  return {
    hrvMs: checkin?.hrvMs == null ? "" : String(checkin.hrvMs),
    hrvStatus: checkin?.hrvStatus ?? "",
    hrvMetric: checkin?.hrvMetric ?? "",
    restingHrBpm: checkin?.restingHrBpm == null ? "" : String(checkin.restingHrBpm),
    measurementSource: checkin?.measurementSource ?? "",
  };
}

function optionalNumber(value: string): number | null {
  return value.trim() === "" ? null : Number(value);
}

export default function CheckinPage() {
  return <Suspense fallback={<p>Loading daily check-in…</p>}><CheckinRoute /></Suspense>;
}

function CheckinRoute() {
  const search = useSearchParams();
  const candidate = search.get("workoutId") ?? "";
  const requestedWorkoutId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(candidate) ? candidate : "";
  const date = search.get("date");
  const requestedDate = isValidDate(date) ? date : "";
  return <CheckinForm key={`${requestedDate}:${requestedWorkoutId}`} requestedWorkoutId={requestedWorkoutId} requestedDate={requestedDate} />;
}

function CheckinForm({ requestedWorkoutId, requestedDate }: { requestedWorkoutId: string; requestedDate: string }) {

    const [message, setMessage] = useState("");
    const [isSaving, setIsSaving] = useState(false);
    const [date, setDate] = useState(requestedDate);
    const pendingRequestedWorkout = useRef(requestedWorkoutId);

    const [existingCheckin, setExistingCheckin] = useState<Checkin | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [loadError, setLoadError] = useState("");

    const [sleepHours, setSleepHours] = useState("");
    const [energy, setEnergy] = useState("");
    const [fatigue, setFatigue] = useState("");
    const [soreness, setSoreness] = useState("");
    const [readings, setReadings] = useState<ReadingFormValues>(emptyReadings);

    // This is for the workout selection in the check in page

    const [workouts, setWorkouts] = useState<WorkoutOption[]>([]);
    const [selectedWorkoutId, setSelectedWorkoutId] = useState(requestedWorkoutId);
    const [workoutSource, setWorkoutSource] = useState("auto");
    const [planOptions, setPlanOptions] = useState<{ id: string; name: string }[]>([]);
    const [plansError, setPlansError] = useState("");
    const [planReload, setPlanReload] = useState(0);
    const [isLoadingWorkouts, setIsLoadingWorkouts] = useState(true);
    const [workoutsError, setWorkoutsError] = useState("");
    
    //This is for the assessment 

    const[assessment, setAssessment] = useState<WorkoutAssessment | null>(null);

    const [recentTraining, setRecentTraining] =
        useState<RecentTraining | null>(null);

    async function saveCheckin(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (isSaving || isLoading || !date || loadError) return;

        const isUpdating = existingCheckin !== null;

        const formData = new FormData(event.currentTarget);
        const sleepValues = String(formData.get("sleepHours") ?? "").trim();

        const readingInput = validateCheckinReadings({
          hrvMs: optionalNumber(readings.hrvMs),
          hrvStatus: readings.hrvStatus || null,
          hrvMetric: readings.hrvMetric || null,
          restingHrBpm: optionalNumber(readings.restingHrBpm),
          measurementSource: readings.measurementSource,
        });
        if (!readingInput.ok) {
          setMessage(readingInput.error);
          return;
        }
    
        setIsSaving(true);
        setMessage("");

        try{
            const response = await fetch("/api/checkins", {
                method: isUpdating ? "PATCH" : "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    date: formData.get("date"),
                    sleepHours: sleepValues === "" ? null : Number(sleepValues),
                    energy: formData.get("energy"),
                    fatigue: formData.get("fatigue"),
                    soreness: formData.get("soreness"),
                    workoutId: selectedWorkoutId || null,
                    ...readingInput.values,
                }),
        })

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error ?? "Unable to save the check-in.");
          }
          setExistingCheckin(data.checkin);
          setReadings(readingsToForm(data.checkin));
          setAssessment(data.assessment ?? null);
          setSelectedWorkoutId(data.checkin.workoutId ?? "");
          setMessage(
  isUpdating ? "Check-in updated." : "Check-in saved."
);
        }catch(error) {
            setMessage(
                error instanceof Error
                  ? error.message
                  : "Unable to save the check-in."
            );
        }finally{
            setIsSaving(false);
        }
    }



    useEffect(() => {
        if(!date) return;

        let actice = true;

        async function loadCheckin() {
            setIsLoading(true);
            setLoadError("");
            setExistingCheckin(null);

            try{
                const response = await fetch(`/api/daily-summary?date=${encodeURIComponent(date)}`);
                const data = await response.json();

                if(!response.ok){
                    throw new Error(data.error ?? "Unable to load the daily check-in.");
                }

                if (actice) {
                    const checkin: Checkin | null = data.checkin
                        ? { ...data.checkin, date: data.date }
                        : null;

                    setRecentTraining(data.recentTraining);

                    setAssessment(data.assessment ?? null);
                  
                    setExistingCheckin(checkin);
                    setReadings(readingsToForm(checkin));
                    setSleepHours(
                      checkin?.sleepHours == null ? "" : String(checkin.sleepHours)
                    );
                    setEnergy(checkin?.energy ?? "");
                    setFatigue(checkin?.fatigue ?? "");
                    setSoreness(checkin?.soreness ?? "");
                    setSelectedWorkoutId(pendingRequestedWorkout.current || checkin?.workoutId || "");
                    pendingRequestedWorkout.current = "";
                    setWorkoutSource("auto");
                  }
            }catch(error){
                if(actice){
                    setLoadError(
                        error instanceof Error
                          ? error.message
                          : "Unable to load the daily check-in."
                    );
                }
            }finally{
                if(actice){
                    setIsLoading(false);
                }
            }
        }

        loadCheckin();

        return () => {
            actice =false;
        }
},[date])


    useEffect(() => {
      const controller = new AbortController();
      async function loadPlans() {
        setPlansError("");
        try {
          const response = await fetch("/api/training-plans", { signal: controller.signal });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error ?? "Unable to load saved plans.");
          if (!controller.signal.aborted) setPlanOptions((previous) => [
            ...data.plans,
            ...previous.filter((entry) => !data.plans.some((plan: { id: string }) => plan.id === entry.id)),
          ]);
        } catch (error) { if (!controller.signal.aborted) setPlansError(error instanceof Error ? error.message : "Unable to load saved plans."); }
      }
      loadPlans(); return () => controller.abort();
    }, [planReload]);

    useEffect(() => {
      const controller = new AbortController();
      async function loadWorkouts() {
        setIsLoadingWorkouts(true); setWorkoutsError("");
        const query = new URLSearchParams();
        if (workoutSource !== "auto") query.set("planId", workoutSource);
        if (selectedWorkoutId) query.set("selectedId", selectedWorkoutId);
        try {
          const response = await fetch(`/api/workouts?${query}`, { signal: controller.signal });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error ?? "Unable to load workouts.");
          if (!controller.signal.aborted) {
            setWorkouts(data.workouts);
            if (data.plan) setPlanOptions((previous) => previous.some((plan) => plan.id === data.plan.id) ? previous : [data.plan, ...previous]);
            if (workoutSource === "auto") setWorkoutSource(data.plan?.id ?? "manual");
          }
        } catch (error) { if (!controller.signal.aborted) setWorkoutsError(error instanceof Error ? error.message : "Unable to load workouts."); }
        finally { if (!controller.signal.aborted) setIsLoadingWorkouts(false); }
      }
      loadWorkouts(); return () => controller.abort();
    }, [workoutSource, selectedWorkoutId]);

// Detect unsaved changes 
// in the event of we need to update unsaved changes 

const enteredSleepHours =
    sleepHours.trim() === "" ?null : Number(sleepHours);

const hasUnsavedChanges = 
    existingCheckin !== null &&
    (
        enteredSleepHours !== existingCheckin.sleepHours ||
        energy !== existingCheckin.energy ||
        fatigue !== existingCheckin.fatigue ||
        soreness !== existingCheckin.soreness ||
        selectedWorkoutId !== (existingCheckin.workoutId ?? "") ||
        optionalNumber(readings.hrvMs) !== (existingCheckin.hrvMs ?? null) ||
        (readings.hrvStatus || null) !== (existingCheckin.hrvStatus ?? null) ||
        (readings.hrvMetric || null) !== (existingCheckin.hrvMetric ?? null) ||
        optionalNumber(readings.restingHrBpm) !== (existingCheckin.restingHrBpm ?? null) ||
        (readings.measurementSource.trim() || null) !== (existingCheckin.measurementSource ?? null)
    );
    const assessmentReady = Boolean(
      date && !isLoading && !loadError && assessment && !isSaving && !hasUnsavedChanges
    );
    const assessmentDecision = assessmentReady && assessment
      ? assessment.decision
      : "pending";

    return (
      <main className={styles.page}>
        <header className={styles.intro}>
          <p className={styles.eyebrow}>A MOMENT BEFORE YOUR RUN</p>
          <h1>Daily check-in</h1>
          <p>Check in with your body, then review the run you have in mind.</p>
        </header>

        <form className={styles.layout} onSubmit={saveCheckin} aria-busy={isLoading || isSaving}>
          <section className={styles.dateBar} aria-label="Check-in date">
            <div className={styles.dateField}>
              <div>
                <label htmlFor="date">Check-in date</label>
                <small>Choose a day to get started.</small>
              </div>
              <input
                id="date"
                name="date"
                type="date"
                value={date}
                onChange={(event) => {
                  setDate(event.target.value);
                  setWorkoutSource("auto");
                  setExistingCheckin(null);
                  setSelectedWorkoutId("");
                  setMessage("");
                  setLoadError("");
                  setIsLoading(Boolean(event.target.value));
                  setRecentTraining(null);
                  setAssessment(null);
                  setReadings(emptyReadings);
                }}
                disabled={isSaving}
                required
              />
            </div>
            <span className={styles.dateStatus}>
              <span aria-hidden="true" />
              {!date ? "Your daily running journal"
                : isLoading ? "Loading your check-in..."
                : loadError ? "Unable to load"
                : hasUnsavedChanges ? "Unsaved changes"
                : existingCheckin ? "Saved check-in"
                : "New check-in"}
            </span>
          </section>

          {loadError && <p role="alert" className={`${styles.error} ${styles.dateError}`}>{loadError}</p>}

          <div className={styles.mainColumn}>
            <section className={styles.card} aria-labelledby="condition-heading">
              <div className={styles.sectionHeading}>
                <span className={styles.sectionNumber} aria-hidden="true">01</span>
                <div>
                  <h2 id="condition-heading">How’s your body feeling?</h2>
                  <p>A quick snapshot before you head out.</p>
                </div>
              </div>

              <fieldset
                className={styles.fields}
                disabled={!date || isLoading || isSaving || Boolean(loadError)}
              >
                <legend className={styles.srOnly}>Your condition</legend>

                <div className={styles.sleepRow}>
                  <label htmlFor="sleepHours">
                    <span className={styles.fieldLabel}>
                      Last night’s sleep <span className={styles.optional}>Optional</span>
                    </span>
                    <span className={styles.fieldHint}>How much sleep did you get?</span>
                  </label>
                  <div className={styles.sleepInput}>
                    <input
                      id="sleepHours"
                      name="sleepHours"
                      type="number"
                      min="0"
                      max="24"
                      step="0.1"
                      placeholder="7.5"
                      value={sleepHours}
                      onChange={(event) => setSleepHours(event.target.value)}
                    />
                    <span aria-hidden="true">hours</span>
                  </div>
                </div>

                <div className={styles.conditionRow}>
                  <label htmlFor="energy">
                    <span className={styles.fieldLabel}>Energy</span>
                    <span className={styles.fieldHint}>Your energy for the day.</span>
                  </label>
                  <select id="energy" name="energy" value={energy} onChange={(event) => setEnergy(event.target.value)} required>
                    <option value="" disabled>Choose level</option>
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                  </select>
                </div>

                <div className={styles.conditionRow}>
                  <label htmlFor="fatigue">
                    <span className={styles.fieldLabel}>Fatigue</span>
                    <span className={styles.fieldHint}>How tired does your body feel?</span>
                  </label>
                  <select id="fatigue" name="fatigue" value={fatigue} onChange={(event) => setFatigue(event.target.value)} required>
                    <option value="" disabled>Choose level</option>
                    <option value="low">Low</option>
                    <option value="moderate">Moderate</option>
                    <option value="high">High</option>
                  </select>
                </div>

                <div className={styles.conditionRow}>
                  <label htmlFor="soreness">
                    <span className={styles.fieldLabel}>Soreness</span>
                    <span className={styles.fieldHint}>Any soreness or pain?</span>
                  </label>
                  <select id="soreness" name="soreness" value={soreness} onChange={(event) => setSoreness(event.target.value)} required>
                    <option value="" disabled>Choose level</option>
                    <option value="none">None</option>
                    <option value="mild">Mild</option>
                    <option value="significant">Significant</option>
                    <option value="pain">Pain</option>
                  </select>
                </div>
              </fieldset>
            </section>

            <section className={styles.card} aria-labelledby="readings-heading">
              <div className={styles.sectionHeading}>
                <span className={styles.sectionNumber} aria-hidden="true">＋</span>
                <div>
                  <h2 id="readings-heading">HRV & watch readings <span className={styles.optional}>Optional</span></h2>
                  <p>Use the status shown by your watch. Leave it blank if it isn’t available.</p>
                </div>
              </div>

              <fieldset className={styles.fields} disabled={!date || isLoading || isSaving || Boolean(loadError)}>
                <legend className={styles.srOnly}>Watch-reported HRV status and optional readings</legend>
                <div className={styles.readingsGrid}>
                  <div className={`${styles.readingField} ${styles.hrvStatusField}`}>
                    <label htmlFor="hrvStatus">Watch-reported HRV status</label>
                    <select
                      id="hrvStatus" name="hrvStatus" value={readings.hrvStatus}
                      aria-describedby="hrv-assessment-hint"
                      onChange={(event) => setReadings(previous => ({ ...previous, hrvStatus: event.target.value }))}
                    >
                      <option value="">Not provided</option>
                      {Object.entries(HRV_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </div>
                  <div className={styles.readingField}>
                    <label htmlFor="restingHrBpm">Resting heart rate (bpm)</label>
                    <div className={styles.readingInput}>
                      <input
                        id="restingHrBpm" name="restingHrBpm" type="number" inputMode="numeric"
                        min="1" max="32767" step="1" placeholder="e.g. 52"
                        aria-describedby="watch-values-note"
                        value={readings.restingHrBpm}
                        onChange={(event) => setReadings(previous => ({ ...previous, restingHrBpm: event.target.value }))}
                      />
                      <span aria-hidden="true">bpm</span>
                    </div>
                  </div>
                </div>
                <p id="hrv-assessment-hint" className={styles.workoutHint}>Your saved HRV status is considered with how you feel and the workout you choose. A missing status stays unknown.</p>

                <details className={styles.readingDetails}>
                  <summary>Additional watch details</summary>
                  <p className={styles.workoutHint}>Optional numbers and source information for your history. Leave anything you don’t know blank.</p>
                  <div className={styles.readingsGrid}>
                    <div className={styles.readingField}>
                      <label htmlFor="hrvMs">HRV value (ms)</label>
                      <div className={styles.readingInput}>
                        <input
                          id="hrvMs" name="hrvMs" type="number" inputMode="decimal"
                          min="0" step="any" placeholder="e.g. 48.5"
                          value={readings.hrvMs}
                          onChange={(event) => setReadings(previous => ({ ...previous, hrvMs: event.target.value }))}
                        />
                        <span aria-hidden="true">ms</span>
                      </div>
                    </div>
                    <div className={styles.readingField}>
                      <label htmlFor="hrvMetric">HRV method</label>
                      <select
                        id="hrvMetric" name="hrvMetric" value={readings.hrvMetric}
                        onChange={(event) => setReadings(previous => ({ ...previous, hrvMetric: event.target.value }))}
                      >
                        <option value="">Not provided</option>
                        <option value="rmssd">RMSSD</option>
                        <option value="sdnn">SDNN</option>
                      </select>
                    </div>
                  </div>
                  <div className={styles.readingSource}>
                    <label htmlFor="measurementSource">Device or source</label>
                    <input
                      id="measurementSource" name="measurementSource" type="text" maxLength={80}
                      placeholder="e.g. Garmin Forerunner or Apple Watch"
                      value={readings.measurementSource}
                      onChange={(event) => setReadings(previous => ({ ...previous, measurementSource: event.target.value }))}
                    />
                  </div>
                </details>
                <p id="watch-values-note" className={styles.workoutHint}>Raw HRV and resting heart rate are saved as context. Suru doesn’t score those numbers or calculate a personal baseline yet.</p>
              </fieldset>
            </section>

            <section className={styles.card} aria-labelledby="workout-heading">
              <div className={styles.sectionHeading}>
                <span className={styles.sectionNumber} aria-hidden="true">02</span>
                <div>
                  <h2 id="workout-heading">The run you have in mind</h2>
                  <p>Choose a saved workout for Suru to review.</p>
                </div>
              </div>

              <div className={styles.workoutField}>
                <label htmlFor="workoutSource">Choose from</label>
                <select id="workoutSource" value={workoutSource === "auto" ? "manual" : workoutSource} disabled={isSaving || isLoading} onChange={(event) => {
                  setWorkoutSource(event.target.value); setSelectedWorkoutId(""); setWorkouts([]); setIsLoadingWorkouts(true);
                }}>
                  <option value="manual">My workout library</option>
                  {planOptions.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
                </select>
                <p><Link href="/training-plans">Browse saved plans →</Link></p>
                {plansError && <p role="alert">{plansError} <button type="button" onClick={() => setPlanReload((value) => value + 1)}>Retry plans</button></p>}
              </div>
              <div className={styles.workoutField}>
                <label htmlFor="selectedWorkout">Intended workout</label>
                <select
                  id="selectedWorkout"
                  value={selectedWorkoutId}
                  onChange={(event) => setSelectedWorkoutId(event.target.value)}
                  disabled={!date || isLoading || isSaving || Boolean(loadError) || isLoadingWorkouts || Boolean(workoutsError) || workouts.length === 0}
                >
                  <option value="">
                    {isLoadingWorkouts ? "Loading workouts..." : "Choose a workout"}
                  </option>
                  {workouts.map((workout) => (
                    <option key={workout.id} value={workout.id}>{workout.scheduledDate ? `${workout.scheduledDate} · ${workout.name}` : workout.name}</option>
                  ))}
                </select>
              </div>

              {workoutsError && <p role="alert" className={styles.error}>{workoutsError}</p>}

              {!isLoadingWorkouts && !workoutsError && workouts.length === 0 ? (
                <div className={styles.emptyWorkouts}>
                  <p>Your workout library is empty. Create a session to review it here.</p>
                  <Link className={styles.inlineLink} href="/workouts/new?returnTo=%2Fcheckin">
                    Create your first workout <span aria-hidden="true">→</span>
                  </Link>
                </div>
              ) : (
                <p className={styles.workoutHint}>Your saved workout template stays unchanged.</p>
              )}

              {selectedWorkoutId && (
                <details className={styles.workoutDisclosure} key={selectedWorkoutId}>
                  <summary>View workout steps</summary>
                  <div className={styles.workoutPreview}>
                    <WorkoutDetails key={selectedWorkoutId} id={selectedWorkoutId} />
                  </div>
                </details>
              )}
            </section>

            <div className={styles.saveFooter}>
              <p>Save your check-in to get an assessment of your intended workout.</p>
              <button
                type="submit"
                className={styles.saveButton}
                disabled={isSaving || isLoading || !date || Boolean(loadError)}
              >
                {isSaving ? "Saving..." : isLoading ? "Loading..." : existingCheckin ? "Update check-in" : "Save check-in"}
                <span aria-hidden="true">→</span>
              </button>
            </div>
            {message && <p role="status" className={styles.message}>{message}</p>}
          </div>

          <aside className={styles.sidebar} aria-label="Assessment and training context">
            <section
              className={`${styles.card} ${styles.assessmentCard}`}
              data-decision={assessmentDecision}
              aria-labelledby="assessment-heading"
              aria-live="polite"
            >
              <div className={styles.assessmentTop}>
                <span aria-hidden="true" />
                <h2 id="assessment-heading">Workout assessment</h2>
              </div>
              <div className={styles.assessmentSymbol} aria-hidden="true">
                {assessmentDecision === "keep" ? "✓" : assessmentDecision === "adjust" ? "↗" : assessmentDecision === "rest" ? "Ⅱ" : "↗"}
              </div>

              {!date ? (
                <>
                  <h3>A little clarity before your run.</h3>
                  <p className={styles.assessmentText}>Choose a date, check in with your body, and pick your intended workout.</p>
                  <ol className={styles.nextSteps}>
                    <li><span>1</span> Record how you’re feeling</li>
                    <li><span>2</span> Choose your workout</li>
                    <li><span>3</span> Save to see your assessment</li>
                  </ol>
                </>
              ) : isLoading ? (
                <>
                  <h3>Getting your check-in.</h3>
                  <p className={styles.assessmentText}>Loading your saved condition and intended workout...</p>
                </>
              ) : loadError ? (
                <>
                  <h3>Let’s try that again.</h3>
                  <p className={styles.assessmentText}>Your check-in couldn’t be loaded. Select the date again to retry.</p>
                </>
              ) : isSaving ? (
                <>
                  <h3>Updating your assessment.</h3>
                  <p className={styles.assessmentText}>Saving your check-in...</p>
                </>
              ) : hasUnsavedChanges ? (
                <>
                  <h3>Your check-in has changed.</h3>
                  <p className={styles.assessmentText}>You have unsaved changes. Save your check-in to update the assessment.</p>
                </>
              ) : assessment ? (
                <>
                  <h3>{assessmentTitles[assessment.decision]}</h3>
                  <p className={styles.assessmentText}>{assessment.explanation}</p>
                </>
              ) : (
                <>
                  <h3>Start with how you feel.</h3>
                  <p className={styles.assessmentText}>Complete and save your check-in to review the workout you have in mind.</p>
                </>
              )}

              {assessmentReady && existingCheckin && (
                <div className={styles.hrvAssessment}>
                  <span>Watch-reported HRV</span>
                  <strong data-hrv-status={existingCheckin.hrvStatus ?? "unknown"}>{formatHrvStatus(existingCheckin.hrvStatus)}</strong>
                </div>
              )}

              <p className={styles.assessmentNote}>
                {assessmentReady && assessment?.decision === "rest"
                  ? "Reported pain takes priority regardless of the intended workout."
                  : assessmentReady && existingCheckin?.workoutId
                    ? "Uses saved energy, fatigue, soreness, HRV status when provided, and workout type. Raw HRV, resting heart rate, sleep, and recent mileage are context only. These are initial product rules."
                    : "Your assessment will use your saved check-in and selected workout."}
              </p>
            </section>

            <section className={styles.card} aria-labelledby="training-heading">
              <div className={styles.trainingHeader}>
                <h2 id="training-heading">Previous 7 days</h2>
                <p>
                  {date && recentTraining && !isLoading && !loadError
                    ? `${recentTraining.startDate} — ${recentTraining.endDate}`
                    : "The seven days before your selected date."}
                </p>
              </div>
              <dl className={styles.trainingMetrics}>
                <div>
                  <dt>Runs logged</dt>
                  <dd>{recentTraining && !isLoading && !loadError ? recentTraining.runCount : "—"}</dd>
                </div>
                <div>
                  <dt>Total distance</dt>
                  <dd>
                    {recentTraining && !isLoading && !loadError ? recentTraining.totalDistanceKm.toFixed(1) : "—"}
                    <span>km</span>
                  </dd>
                </div>
              </dl>
              <p className={styles.contextHint}>
                {date ? "Training context for this check-in. Totals reflect logged runs." : "Select a date to see your recent training."}
              </p>
            </section>

            {date && existingCheckin && !isLoading && !loadError && (
              <details className={`${styles.card} ${styles.snapshot}`}>
                <summary>View saved check-in</summary>
                <dl>
                  <dt>Sleep</dt>
                  <dd>{existingCheckin.sleepHours === null ? "Not recorded" : `${existingCheckin.sleepHours} hours`}</dd>
                  <dt>Energy</dt><dd>{existingCheckin.energy}</dd>
                  <dt>Fatigue</dt><dd>{existingCheckin.fatigue}</dd>
                  <dt>Soreness</dt><dd>{existingCheckin.soreness}</dd>
                  <dt>HRV</dt><dd>{existingCheckin.hrvMs == null ? "Not recorded" : `${existingCheckin.hrvMs} ms`}</dd>
                  <dt>Resting heart rate</dt><dd>{existingCheckin.restingHrBpm == null ? "Not recorded" : `${existingCheckin.restingHrBpm} bpm`}</dd>
                  <dt>HRV status</dt><dd>{formatHrvStatus(existingCheckin.hrvStatus)}</dd>
                  <dt>HRV method</dt><dd>{existingCheckin.hrvMetric?.toUpperCase() ?? "Not provided"}</dd>
                  <dt>Device / source</dt><dd>{existingCheckin.measurementSource ?? "Not provided"}</dd>
                </dl>
              </details>
            )}
          </aside>
        </form>
      </main>
    );
}
