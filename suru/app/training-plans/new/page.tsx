"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import type { GeneratedTrainingPlan } from "@/app/lib/training-plan-generator";
import type {
  PersonalBest,
  TrainingPlanInput,
  Weekday,
} from "@/app/lib/training-plan-input";
import styles from "./training-plan-form.module.css";


import { summarizeWorkout } from "@/app/lib/workout-summary";
import { TRAINING_PLAN_POLICY } from "@/app/lib/training-plan-policy";
import { formatPaceRange } from "@/app/lib/training-plan-paces";
import { formatDuration } from "@/app/workouts/workout-display";

//type that combines both planning window and available date

type TrainingPlanPreview = GeneratedTrainingPlan & { previewFingerprint: string };



const weekdayOptions: { value: Weekday; label: string }[] = [
  { value: "mon", label: "Monday" },
  { value: "tue", label: "Tuesday" },
  { value: "wed", label: "Wednesday" },
  { value: "thu", label: "Thursday" },
  { value: "fri", label: "Friday" },
  { value: "sat", label: "Saturday" },
  { value: "sun", label: "Sunday" },
];


//helper function takes in time and date to build a PB type 
function buildPersonalBest(  minutes: string,
    seconds: string,
    achievedOn: string,
    label: string) : PersonalBest | null{
        if (minutes === "" && seconds === "") {
            if (achievedOn !== "") {
              throw new Error(`Enter a time for your ${label}, or clear its date.`);
            }
        
            return null;
          }
        
          return {
            timeSeconds: Number(minutes) * 60 + Number(seconds),
            achievedOn: achievedOn || null,
          };
    }


export default function NewTrainingPlanPage() {
  const [weeklyDistanceKm, setWeeklyDistanceKm] = useState("");
  const [runningDaysPerWeek, setRunningDaysPerWeek] = useState("");

  const [fiveKmMinutes, setFiveKmMinutes] = useState("");
  const [fiveKmSeconds, setFiveKmSeconds] = useState("");
  const [fiveKmAchievedOn, setFiveKmAchievedOn] = useState("");

  const [tenKmMinutes, setTenKmMinutes] = useState("");
  const [tenKmSeconds, setTenKmSeconds] = useState("");
  const [tenKmAchievedOn, setTenKmAchievedOn] = useState("");

  const [goalType, setGoalType] = useState<"finish" | "time">("finish");
  const [targetDate, setTargetDate] = useState("");
  const [targetMinutes, setTargetMinutes] = useState("");
  const [targetSeconds, setTargetSeconds] = useState("");
  

  const [availableDays, setAvailableDays] = useState<Weekday[]>([]);

  const [trainingDaysPerWeek, setTrainingDaysPerWeek] = useState("");

  const [preferredLongRunDay, setPreferredLongRunDay] =
    useState<Weekday | "">("");


//Status for submitting
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");
    const [submitSuccess, setSubmitSuccess] = useState("");

    const [preview, setPreview] = useState<TrainingPlanPreview | null>(null);
    const [planName, setPlanName] = useState("");
    const [isSavingPlan, setIsSavingPlan] = useState(false);
    const [saveError, setSaveError] = useState("");
    const [savedPlan, setSavedPlan] = useState<{ id: string; name: string } | null>(null);
    const creationKey = useRef("");
    const saveInFlight = useRef(false);



    function handleWeekdayChange(day: Weekday, checked: boolean) {
    setAvailableDays((previous) =>
      checked
        ? previous.includes(day)
          ? previous
          : [...previous, day]
        : previous.filter((value) => value !== day)
    );

    if (!checked) {
      setPreferredLongRunDay((previous) => previous === day ? "" : previous);
    }
  }

  const selectedDays = weekdayOptions.filter((day) => availableDays.includes(day.value));
  const dateLabel = targetDate
    ? `${targetDate.slice(8, 10)} / ${targetDate.slice(5, 7)} / ${targetDate.slice(0, 4)}`
    : "Your date to choose";
  const workoutsByDate = new Map(
    (preview?.workouts ?? []).map((workout) => [workout.date, workout])
  );



//take in form values and convert to API format and then POST
    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
      
        if (isSubmitting || saveInFlight.current) return;
      
        setSubmitError("");
        setSubmitSuccess("");
        setPreview(null);
        setIsSubmitting(true);
      
        try {
          const goalBase = {
            distanceKm: 5 as const,
            targetDate,
            availableDays,
            trainingDaysPerWeek: Number(trainingDaysPerWeek),
            preferredLongRunDay: preferredLongRunDay || null,
          };
      
          const body: TrainingPlanInput = {
            profile: {
              weeklyDistanceKm: Number(weeklyDistanceKm),
              runningDaysPerWeek: Number(runningDaysPerWeek),
              fiveKmBest: buildPersonalBest(
                fiveKmMinutes,
                fiveKmSeconds,
                fiveKmAchievedOn,
                "5 km PB"
              ),
              tenKmBest: buildPersonalBest(
                tenKmMinutes,
                tenKmSeconds,
                tenKmAchievedOn,
                "10 km PB"
              ),
            },
            goal:
              goalType === "finish"
                ? {
                    ...goalBase,
                    goalType: "finish",
                    targetTimeSeconds: null,
                  }
                : {
                    ...goalBase,
                    goalType: "time",
                    targetTimeSeconds:
                      Number(targetMinutes) * 60 + Number(targetSeconds),
                  },
          };
      
          const response = await fetch("/api/training-plans/preview", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
          });
      
          const data: unknown = await response.json();
      
          if (!response.ok) {
            const message =
              typeof data === "object" &&
              data !== null &&
              "error" in data &&
              typeof data.error === "string"
                ? data.error
                : "Unable to check your training plan inputs.";
      
            throw new Error(message);
          }

          const previewData = data as TrainingPlanPreview;

          setPreview(previewData);
          setPlanName(`5 km plan · ${previewData.planningWindow.targetDate}`);
          creationKey.current = crypto.randomUUID();
          setSaveError("");
          setSavedPlan(null);
      
          setSubmitSuccess(
                    "Your weekly targets and individual draft workouts are ready. Nothing has been saved."
          );
        } catch (error) {
          setSubmitError(
            error instanceof Error
              ? error.message
              : "Something went wrong. Please try again."
          );
        } finally {
          setIsSubmitting(false);
        }
      }




  async function handleSavePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview || saveInFlight.current || savedPlan) return;
    saveInFlight.current = true;
    setIsSavingPlan(true);
    setSaveError("");
    try {
      const response = await fetch("/api/training-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: planName.trim(), creationKey: creationKey.current,
          referenceDate: preview.planningWindow.referenceDate,
          previewFingerprint: preview.previewFingerprint, input: preview.input,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to save the plan.");
      setSavedPlan(data.plan);
      setSubmitSuccess("Plan saved. Its workouts are ready to choose from your saved plans or daily check-in.");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Unable to save the plan. Please retry.");
    } finally {
      saveInFlight.current = false;
      setIsSavingPlan(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <div className={styles.masthead}>
          <span>Suru running journal</span><Link href="/training-plans">Your saved plans ↗</Link>
        </div>
        <div className={styles.layout}>
          <aside className={styles.intro} aria-label="Training plan overview">
            <div className={styles.eyebrow}><span /> A new chapter</div>
            <h1>A little plan.<br />A long<br />{" "}<em>way to go.</em></h1>
            <p className={styles.introText}>Every runner starts somewhere. Let’s find your starting point, your finish line, and the days in between.</p>
            <svg className={styles.routeDrawing} viewBox="0 0 320 165" fill="none" aria-hidden="true">
              <path className={styles.contour} d="M-20 125C35 20 102 180 176 77S290 0 345 65M-20 142C35 37 102 197 176 94S290 17 345 82M-20 159C35 54 102 214 176 111S290 34 345 99" />
              <path className={styles.route} d="M28 111C52 41 81 45 102 91S161 136 184 85S247 27 286 52" />
              <circle cx="28" cy="111" r="6" className={styles.routeStart} />
              <circle cx="286" cy="52" r="6" className={styles.routeEnd} />
              <path d="M286 46V24L302 29L286 35" className={styles.flag} />
              <text x="17" y="143">HERE</text><text x="259" y="83">WHAT’S NEXT</text>
            </svg>
            <nav className={styles.sectionNav} aria-label="Form sections">
              <a href="#starting-point"><span>01</span> Your starting point <span aria-hidden="true">↗</span></a>
              <a href="#finish-line"><span>02</span> Your finish line <span aria-hidden="true">↗</span></a>
              <a href="#your-week"><span>03</span> Your kind of week <span aria-hidden="true">↗</span></a>
            </nav>
            <div className={styles.planNote}>
              <div className={styles.noteHeading}>The plan you’re shaping <span aria-hidden="true">↗</span></div>
              <div className={styles.noteDistance}>5<span>km</span></div>
              <p>{goalType === "finish" ? "Go the distance" : "Work towards a time"}</p>
              <dl className={styles.noteDetails}>
                <div><dt>Goal date</dt><dd>{dateLabel}</dd></div>
                <div><dt>Available</dt><dd>{selectedDays.length ? `${selectedDays.length} ${selectedDays.length === 1 ? "day" : "days"} a week` : "Your week to choose"}</dd></div>
              </dl>
              <span className={styles.noteFoot}>Your setup stays on this page until you leave.</span>
            </div>
          </aside>
          
          
          <div className={styles.formColumn}>
          <form
                className={styles.form}
                onSubmit={handleSubmit}
                onChange={() => {
                    setSubmitError("");
                    setSubmitSuccess("");
                    setPreview(null);
                    setSavedPlan(null);
                    setSaveError("");
                }}
                >
            <fieldset className={styles.formFields} disabled={isSubmitting || isSavingPlan}>
              <legend className={styles.srOnly}>Training plan details</legend>
            <section className={styles.section} id="starting-point" aria-labelledby="starting-point-title">
              <header className={styles.sectionHeading}>
                <span className={styles.sectionNumber}>01</span>
                <div><p className={styles.kicker}>The here & now</p><h2 id="starting-point-title">Your starting point.</h2></div>
              </header>
              <p className={styles.sectionDescription}>Tell us what running looks like for you right now. An ordinary week is a good place to start.</p>
              <div className={styles.twoColumns}>
                <div className={styles.field}>
                  <label htmlFor="weeklyDistanceKm">Typical weekly distance</label>
                  <div className={styles.unitInput}>
                    <input id="weeklyDistanceKm" name="weeklyDistanceKm" aria-describedby="weekly-distance-help" type="number" min="0" step="0.1" required placeholder="0" value={weeklyDistanceKm} onChange={(event) => setWeeklyDistanceKm(event.target.value)} />
                    <span aria-hidden="true">km</span>
                  </div>
                  <span className={styles.fieldHint} id="weekly-distance-help">Distance in kilometres.</span>
                </div>
                <div className={styles.field}>
                  <label htmlFor="runningDaysPerWeek">Current running days</label>
                  <div className={styles.unitInput}>
                    <input id="runningDaysPerWeek" name="runningDaysPerWeek" aria-describedby="running-days-help" type="number" min="0" max="7" step="1" required placeholder="0" value={runningDaysPerWeek} onChange={(event) => setRunningDaysPerWeek(event.target.value)} />
                    <span aria-hidden="true">/ week</span>
                  </div>
                  <span className={styles.fieldHint} id="running-days-help">Days per week, rather than number of runs.</span>
                </div>
              </div>
              <div className={styles.subheading}><h3>A couple of reference points</h3><span>Optional</span></div>
              <p className={styles.helper}>Have a personal best? Add it here. Leave the time blank if you don’t have one. Dates are optional for planning; a recent achievement date is needed for pace estimates.</p>
              <div className={styles.personalBests}>
                <fieldset className={styles.pb}>
                  <legend><span>5</span> km personal best</legend>
                  <div className={styles.timePair}>
                    <div className={styles.field}>
                      <label htmlFor="fiveKmMinutes">Minutes</label>
                      <input id="fiveKmMinutes" name="fiveKmMinutes" type="number" min="0" step="1" placeholder="—" value={fiveKmMinutes} onChange={(event) => setFiveKmMinutes(event.target.value)} />
                    </div>
                    <span className={styles.timeColon} aria-hidden="true">:</span>
                    <div className={styles.field}>
                      <label htmlFor="fiveKmSeconds">Seconds</label>
                      <input id="fiveKmSeconds" name="fiveKmSeconds" type="number" min="0" max="59" step="1" placeholder="—" value={fiveKmSeconds} onChange={(event) => setFiveKmSeconds(event.target.value)} />
                    </div>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="fiveKmAchievedOn">Date achieved <span>Optional</span></label>
                    <input id="fiveKmAchievedOn" name="fiveKmAchievedOn" type="date" value={fiveKmAchievedOn} onChange={(event) => setFiveKmAchievedOn(event.target.value)} />
                  </div>
                </fieldset>
                <fieldset className={styles.pb}>
                  <legend><span>10</span> km personal best</legend>
                  <div className={styles.timePair}>
                    <div className={styles.field}>
                      <label htmlFor="tenKmMinutes">Minutes</label>
                      <input id="tenKmMinutes" name="tenKmMinutes" type="number" min="0" step="1" placeholder="—" value={tenKmMinutes} onChange={(event) => setTenKmMinutes(event.target.value)} />
                    </div>
                    <span className={styles.timeColon} aria-hidden="true">:</span>
                    <div className={styles.field}>
                      <label htmlFor="tenKmSeconds">Seconds</label>
                      <input id="tenKmSeconds" name="tenKmSeconds" type="number" min="0" max="59" step="1" placeholder="—" value={tenKmSeconds} onChange={(event) => setTenKmSeconds(event.target.value)} />
                    </div>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="tenKmAchievedOn">Date achieved <span>Optional</span></label>
                    <input id="tenKmAchievedOn" name="tenKmAchievedOn" type="date" value={tenKmAchievedOn} onChange={(event) => setTenKmAchievedOn(event.target.value)} />
                  </div>
                </fieldset>
              </div>
            </section>
            <section className={styles.section} id="finish-line" aria-labelledby="finish-line-title">
              <header className={styles.sectionHeading}>
                <span className={styles.sectionNumber}>02</span>
                <div><p className={styles.kicker}>Something to run towards</p><h2 id="finish-line-title">Your finish line.</h2></div>
                <span className={styles.distanceTag}>5 KM</span>
              </header>
              <p className={styles.sectionDescription}>A first finish or a time to aim for. Give your next chapter a direction.</p>
              <div className={styles.field}>
                <label htmlFor="goalType">What do you want to achieve?</label>
                <select id="goalType" name="goalType" value={goalType} onChange={(event) => setGoalType(event.target.value === "time" ? "time" : "finish")}>
                  <option value="finish">Complete 5 km</option>
                  <option value="time">Complete 5 km within a target time</option>
                </select>
              </div>
              {goalType === "time" && (
                <fieldset className={styles.targetTime}>
                  <legend>Target finish time</legend>
                  <div className={styles.timePair}>
                    <div className={styles.field}>
                      <label htmlFor="targetMinutes">Minutes</label>
                      <input id="targetMinutes" name="targetMinutes" type="number" min="0" step="1" required placeholder="0" value={targetMinutes} onChange={(event) => setTargetMinutes(event.target.value)} />
                    </div>
                    <span className={styles.timeColon} aria-hidden="true">:</span>
                    <div className={styles.field}>
                      <label htmlFor="targetSeconds">Seconds</label>
                      <input id="targetSeconds" name="targetSeconds" type="number" min="0" max="59" step="1" placeholder="00" value={targetSeconds} onChange={(event) => setTargetSeconds(event.target.value)} />
                    </div>
                  </div>
                </fieldset>
              )}
              <div className={`${styles.field} ${styles.goalDate}`}>
                <label htmlFor="targetDate">When’s the goal?</label>
                <input id="targetDate" name="targetDate" type="date" required value={targetDate} onChange={(event) => setTargetDate(event.target.value)} aria-describedby="goal-date-help" />
                <span className={styles.fieldHint} id="goal-date-help">Plans start next Monday. Choose a goal date after the first full training week.</span>
              </div>
            </section>
            <section className={styles.section} id="your-week" aria-labelledby="your-week-title">
              <header className={styles.sectionHeading}>
                <span className={styles.sectionNumber}>03</span>
                <div><p className={styles.kicker}>Make room for running</p><h2 id="your-week-title">Your kind of week.</h2></div>
              </header>
              <p className={styles.sectionDescription}>A plan should fit into your life. Choose the days you can usually make time for a run.</p>
              <fieldset className={styles.daysFieldset}>
                <legend>Available training days <span>Choose at least one</span></legend>
                <div className={styles.weekdays}>
                  {weekdayOptions.map((day, index) => (
                    <label key={day.value} className={styles.day}>
                      <input type="checkbox" name="availableDays" value={day.value} checked={availableDays.includes(day.value)} onChange={(event) => handleWeekdayChange(day.value, event.target.checked)} />
                      <span className={styles.dayFace}>
                        <span className={styles.dayIndex} aria-hidden="true">0{index + 1}</span>
                        <span className={styles.dayShort} aria-hidden="true">{day.label.slice(0, 3)}</span>
                        <span className={styles.srOnly}>{day.label}</span>
                        <span className={styles.dayCheck} aria-hidden="true">{availableDays.includes(day.value) ? "✓" : "+"}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <p className={styles.daysHint} aria-live="polite">{selectedDays.length ? `${selectedDays.length} ${selectedDays.length === 1 ? "day" : "days"} selected · ${selectedDays.map((day) => day.label.slice(0, 3)).join(", ")}` : "Your week is open. Pick the days that work for you."}</p>
              </fieldset>

              <div className={`${styles.field} ${styles.trainingFrequency}`}>
                <label htmlFor="trainingDaysPerWeek">
                    How many days a week would you like to run?
                </label>

                <input
                    id="trainingDaysPerWeek"
                    name="trainingDaysPerWeek"
                    type="number"
                    min="1"
                    max={Math.max(1, availableDays.length)}
                    step="1"
                    required
                    disabled={availableDays.length === 0}
                    value={trainingDaysPerWeek}
                    onChange={(event) =>
                    setTrainingDaysPerWeek(event.target.value)
                    }
                    aria-describedby="training-frequency-help"
                />

                <span
                    className={styles.fieldHint}
                    id="training-frequency-help"
                >
                    Choose your available weekdays first, then how many of those
                    days you want to run.
                </span>
            </div>


              <div className={styles.longRun}>
                <span className={styles.longRunIcon} aria-hidden="true">↝</span>
                <div className={styles.field}>
                  <label htmlFor="preferredLongRunDay">A day for going a little further <span>Optional</span></label>
                  <p className={styles.helper}>Have a preferred long-run day? We’ll keep it with your setup.</p>
                  <select id="preferredLongRunDay" name="preferredLongRunDay" value={preferredLongRunDay} disabled={availableDays.length === 0} onChange={(event) => {
                    const selectedDay = weekdayOptions.find((day) => day.value === event.target.value);
                    setPreferredLongRunDay(selectedDay?.value ?? "");
                  }}>
                    <option value="">No preference</option>
                    {selectedDays.map((day) => <option key={day.value} value={day.value}>{day.label}</option>)}
                  </select>
                  {!selectedDays.length && <span className={styles.fieldHint}>Choose your available days above first.</span>}
                </div>
              </div>
            </section>

            </fieldset>

            <div className={styles.submitArea}>
                <button
                    className={styles.submitButton}
                    type="submit"
                    disabled={isSubmitting || isSavingPlan}
                >
                    {isSubmitting ? "Checking your inputs…" : "Generate plan preview"}
                </button>

                {submitError && <p role="alert">{submitError}</p>}

                {submitSuccess && <p role="status">{submitSuccess}</p>}
            </div>

            {preview && (
              <section
                className={styles.preview}
                aria-labelledby="planning-preview-title"
              >
                <p className={styles.kicker}>Your available time</p>
                <h2 id="planning-preview-title">Room for the work ahead.</h2>

                <dl className={styles.previewStats}>
                  <div>
                    <dt>Training window</dt>
                    <dd>
                      {preview.planningWindow.fullWeeks} full weeks
                      {" + "}
                      {preview.planningWindow.extraDays} days
                    </dd>
                  </div>
                  <div>
                    <dt>Possible training dates</dt>
                    <dd>{preview.availableTrainingDates.length}</dd>
                  </div>
                  <div>
                    <dt>Planned runs</dt>
                    <dd>
                      {preview.weeks.reduce((total, week) => total + week.plannedDates.length, 0)}
                    </dd>
                  </div>
                </dl>

                <p className={styles.helper}>
                  Plan starts:{" "}
                  <time dateTime={preview.planningWindow.startDate}>
                    {preview.planningWindow.startDate}
                  </time>
                  {" · "}
                  Goal date:{" "}
                  <time dateTime={preview.planningWindow.targetDate}>
                    {preview.planningWindow.targetDate}
                  </time>
                  . Each week includes its phase, distance budget and selected running dates.
                  Every selected running date includes a draft workout with its own steps and distance.
                </p>
                <p className={styles.helper}>
                  Week one is a full Monday–Sunday week. The final week may be shorter.
                  Unselected slots stay available.
                </p>
                <aside className={styles.paceGuide} aria-labelledby="pace-guide-title" data-status={preview.paceGuidance.status}>
                  <p className={styles.kicker}>PB-based pace guidance</p>
                  <h3 id="pace-guide-title">
                    {preview.paceGuidance.status === "estimated" ? "Estimated training ranges" : "Effort guidance for now"}
                  </h3>
                  {preview.paceGuidance.reference && (
                    <p className={styles.helper}>
                      Reference: {preview.paceGuidance.reference.distanceKm} km in{" "}
                      {formatDuration(preview.paceGuidance.reference.timeSeconds)}
                      {" · "}
                      {preview.paceGuidance.reference.achievedOn ?? "Achievement date unknown"}
                    </p>
                  )}
                  <p className={styles.helper}>{preview.paceGuidance.explanation}</p>
                  {preview.paceGuidance.status === "estimated" && (
                    <>
                      <dl className={styles.paceStats}>
                        <div><dt>Easy running</dt><dd>{formatPaceRange(preview.paceGuidance.ranges.easy)}</dd></div>
                        <div><dt>Tempo efforts</dt><dd>{formatPaceRange(preview.paceGuidance.ranges.tempo)}</dd></div>
                        <div><dt>Interval efforts</dt><dd>{formatPaceRange(preview.paceGuidance.ranges.interval)}</dd></div>
                      </dl>
                      <p className={styles.helper}>Open a session for its step-specific ranges. Warm-ups, cool-downs and recovery jogging use slower ranges. These prototype estimates use your PB, not your goal time.</p>
                    </>
                  )}
                </aside>
                <p className={styles.helper}>
                  Draft progression uses only your entered routine: build weeks add up to{" "}
                  {TRAINING_PLAN_POLICY.buildIncreaseFraction * 100}%, capped at{" "}
                  {TRAINING_PLAN_POLICY.maximumIncreaseOverBaseline * 100}% above the starting budget.
                  Recovery weeks use {TRAINING_PLAN_POLICY.recoveryDistanceFraction * 100}% of the
                  preceding build level; taper weeks use {TRAINING_PLAN_POLICY.taperDistanceFraction * 100}%.
                  Running frequency stays stable.
                  Eligible time-goal build weeks hold distance while considering one tempo or interval session.
                  These prototype rules are not validated safety limits or a finish-time prediction.
                </p>
                <p className={styles.helper}>
                  Full foundation/build weeks can include a long run with at least{" "}
                  {TRAINING_PLAN_POLICY.minimumRunsForLongRun} runs. Tempo and intervals are
                  considered for time goals with at least {TRAINING_PLAN_POLICY.minimumRunsForQuality} runs,
                  when the budget and session spacing fit. Pace ranges appear when an eligible PB is available.
                </p>

                {preview.weeks.length === 0 ? (
  <p className={styles.helper}>
    There are no training days between the plan start and your goal.
    Try choosing a later goal date.
  </p>
) : (
  <div className={styles.weekGroups}>
    {preview.weeks.map((week) => {
      const target = preview.weeklyTargets.find(
        (entry) =>
          entry.weekNumber === week.weekNumber &&
          entry.startDate === week.startDate &&
          entry.endDate === week.endDate
      );
      const isFirstWeek = week.startDate === preview.firstWeekTarget.startDate;

      return (
            <details
                key={week.startDate}
                className={styles.weekGroup}
                open={week.weekNumber === 1}
            >
                <summary>
                <strong>Week {week.weekNumber}</strong>
                {target && (
                  <span className={styles.phaseBadge} data-phase={target.phase}>
                    {target.phase}
                  </span>
                )}

                <span className={styles.weekRange}>
                    {week.startDate} → {week.endDate}
                    {" · "}
                    {week.plannedDates.length} planned / {week.availableDates.length} available
                </span>
                </summary>

                {target && (
                  <div className={styles.weekTarget} data-phase={target.phase}>
                    <p className={styles.kicker}>
                      {target.phase} · {isFirstWeek ? "Starting target" : "Weekly target"}
                    </p>

                    <dl className={styles.previewStats}>
                      <div>
                        <dt>Distance budget</dt>
                        <dd>
                          {(
                            target.totalDistanceMeters / 1000
                          ).toLocaleString("en-GB", {
                            maximumFractionDigits: 3,
                          })}
                          {" km"}
                        </dd>
                      </div>
                      <div>
                        <dt>Planned runs</dt>
                        <dd>{target.runCount}</dd>
                      </div>
                    </dl>

                    <p className={styles.helper}>
                      {target.explanation}
                    </p>
                    <p className={styles.helper}>
                      {target.runCount === 0
                        ? "No workouts are generated for a week without selected running dates."
                        : "Workout roles share this week's exact distance budget. Open a session for its steps, available pace ranges, and placement explanation. Nothing is saved yet."}
                    </p>
                  </div>
                )}

                {week.isPartialWeek && (
                  <p className={styles.helper}>
                    Partial week · Up to {week.runLimit} {week.runLimit === 1 ? "run" : "runs"}.
                  </p>
                )}

                {week.availableDates.length === 0 ? (
                <p className={styles.helper}>
                    No available training dates in this week.
                </p>
                ) : (
                <ul
                    className={styles.dateList}
                    aria-label={`Available dates for week ${week.weekNumber}`}
                    tabIndex={0}
                >
                    {week.availableDates.map((trainingDate) => {
                      const planned = week.plannedDates.find(
                        (entry) => entry.date === trainingDate.date
                      );
                      const workout = workoutsByDate.get(trainingDate.date);
                      const distanceMeters = workout
                        ? summarizeWorkout(workout.steps).distanceBasedMeters
                        : null;

                      return (
                        <li
                          key={trainingDate.date}
                          className={planned ? styles.plannedDate : styles.availableDate}
                          data-workout-type={workout?.workoutType}
                        >
                          <span className={styles.dateIdentity}>
                            <span className={styles.dateWeekday}>
                              {weekdayOptions.find(
                                (day) => day.value === trainingDate.weekday
                              )?.label}
                              <span className={styles.dateStatus} data-workout-type={workout?.workoutType}>
                                {workout ? workout.name : planned ? "Planned run" : "Available"}
                              </span>
                            </span>
                            {planned?.isPreferredLongRunDay && (
                              <span className={styles.preferenceLabel}>Long-run preference</span>
                            )}
                          </span>
                          <span className={styles.dateMetrics}>
                            {distanceMeters !== null && (
                              <strong className={styles.workoutDistance}>
                                {(distanceMeters / 1000).toLocaleString("en-GB", {
                                  maximumFractionDigits: 3,
                                })}
                                {" km"}
                              </strong>
                            )}
                            {workout?.steps.length === 1 && workout.steps[0].paceRange && (
                              <span className={styles.workoutPace}>{formatPaceRange(workout.steps[0].paceRange)}</span>
                            )}
                            <time dateTime={trainingDate.date}>{trainingDate.date}</time>
                          </span>
                          {workout && (
                            <details className={styles.workoutSteps}>
                              <summary>View session · {workout.steps.length} {workout.steps.length === 1 ? "step" : "steps"}</summary>
                              <p className={styles.helper}>{workout.explanation}</p>
                              <ol className={styles.workoutStepList}>
                                {workout.steps.map((step, index) => (
                                  <li key={`${workout.date}-${index}`}>
                                    <span className={styles.stepNumber} aria-hidden="true">{index + 1}</span>
                                    <span>
                                      <strong>{step.label}</strong>
                                      <span className={styles.stepEffort}>{step.effort} effort</span>
                                    </span>
                                    <span className={styles.stepMetrics}>
                                      <span className={styles.stepDistance}>
                                        {(step.distanceMeters / 1000).toLocaleString("en-GB", { maximumFractionDigits: 3 })} km
                                      </span>
                                      <span className={styles.stepPace}>
                                        {step.paceRange ? formatPaceRange(step.paceRange) : "Effort only"}
                                      </span>
                                    </span>
                                  </li>
                                ))}
                              </ol>
                            </details>
                          )}
                        </li>
                      );
                    })}
                </ul>
                )}
            </details>
            );
          })}
        </div>
        )}
              </section>
            )}

            <footer className={styles.formFooter}>
              <span className={styles.footerMark} aria-hidden="true">s.</span>
              <div><strong>A starting point, written by you.</strong><p>{savedPlan ? "Your plan and workouts are saved. Open your saved plan to choose a session." : "Review your weekly targets and individual draft workouts, then save your plan below."}</p></div>
            </footer>
          </form>
          {preview && (
            <form className={styles.savePanel} onSubmit={handleSavePlan} aria-busy={isSavingPlan}>
              <p className={styles.kicker}>Keep your next chapter</p>
              <h2>Save this plan.</h2>
              <p className={styles.helper}>Save the plan, its weekly targets and every workout together. You can choose a saved session in daily check-in whenever you need it.</p>
              <div className={styles.field}>
                <label htmlFor="planName">Plan name</label>
                <input id="planName" name="planName" value={planName} maxLength={100} required disabled={isSavingPlan || Boolean(savedPlan)} onChange={(event) => { setPlanName(event.target.value); setSaveError(""); }} />
              </div>
              {saveError && <p className={styles.saveError} role="alert">{saveError}</p>}
              {savedPlan ? (
                <div className={styles.saveActions}>
                  <p role="status">“{savedPlan.name}” is saved with all its workouts.</p>
                  <Link className={styles.savedPlanLink} href={`/training-plans/${savedPlan.id}`}>Open saved plan ↗</Link>
                  <Link href="/training-plans">All saved plans</Link>
                </div>
              ) : (
                <button className={styles.submitButton} type="submit" disabled={isSavingPlan || !planName.trim()}>{isSavingPlan ? "Saving plan and workouts…" : "Save plan and workouts"}</button>
              )}
            </form>
          )}
          </div>


        </div>
        <div className={styles.pageFooter}><span>Suru / Find your own rhythm.</span><span>One run at a time.</span></div>
      </div>
    </main>
  );
}
