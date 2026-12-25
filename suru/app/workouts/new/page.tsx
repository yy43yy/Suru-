"use client"

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "./workout-form.module.css";
import WorkoutStepFields from "./workout-step-fields";
import { readWorkoutSteps } from "./workout-form-values";
import { workoutTypes } from "../workout-display";

export default function NewWorkoutPage() {
    const [stepIds, setStepIds] = useState<number[]>([1]);
    const nextStepId = useRef(2);
    const router = useRouter();
    const [isSaving, setIsSaving] = useState(false);
    const [message, setMessage] = useState("");
    const [name, setName] = useState("");
    const [workoutType, setWorkoutType] = useState("");
    const selectedType = workoutTypes.find(type => type.value === workoutType);
    
    function addStep() {
      const id = nextStepId.current;
      nextStepId.current += 1;
    
      setStepIds((previous) => [...previous, id]);
    }
    
    function removeStep(id: number) {
      setStepIds((previous) =>
        previous.length > 1
          ? previous.filter((stepId) => stepId !== id)
          : previous
      );
    }

    async function saveWorkout(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
      
        if (isSaving) return;
        const returnTo = new URL(window.location.href).searchParams.get("returnTo");

        const returnToCheckin = returnTo ==="/checkin"
        const formData = new FormData(event.currentTarget);
      
        let steps: ReturnType<typeof readWorkoutSteps>;

        try {
          steps = readWorkoutSteps(formData, stepIds);
        } catch (error) {
          setMessage(error instanceof Error ? error.message : "Check your workout steps.");
          return;
        }
      
        const workout = {
          name: String(formData.get("name") ?? "").trim(),
          workoutType: String(formData.get("workoutType") ?? ""),
          steps,
        };
      
        setIsSaving(true);
        setMessage("");
      
        try {
          const response = await fetch("/api/workouts", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(workout),
          });
      
          const data = await response.json();
      
          if (!response.ok) {
            throw new Error(data.error ?? "Unable to save workout.");
          }
      
          setMessage(
            returnToCheckin
            ?"Workout saved. Returning to check-in..."
            :"Workout saved. Opening details...");
          router.push(
            returnToCheckin
            ?`/checkin`
            :`/workouts/${data.workout.id}`);
        } catch (error) {
          setMessage(
            error instanceof Error
              ? error.message
              : "Unable to save workout."
          );
        } finally {
          setIsSaving(false);
        }
      }
 

    return (
      <main className={styles.page} data-type={workoutType}>
        <div className={styles.shell}>
          <nav className={styles.breadcrumb} aria-label="Workout navigation">
            <Link href="/workouts"><span aria-hidden="true">←</span> The collection</Link>
            <span>WORKOUT / THE BUILDER</span>
          </nav>

          <header className={styles.hero}>
            <div className={styles.heroTop}>
              <span><i aria-hidden="true" /> SURU TRAINING CLUB</span>
              <span>A LITTLE STRUCTURE. ALL YOUR OWN.</span>
            </div>
            <div className={styles.heroContent}>
              <div>
                <p className={styles.eyebrow}>THE WORKOUT BUILDER</p>
                <h1>Your next run.<br /><span>By design.</span></h1>
                <p className={styles.heroDescription}>Name the session. Shape the steps.<br />Make something worth coming back to.</p>
              </div>
              <div className={styles.heroArtwork} aria-hidden="true">
                <svg viewBox="0 0 290 230" fill="none">
                  <g stroke="currentColor" strokeWidth="1">
                    {[0, 1, 2, 3].map(lane => <rect key={lane} x={20 + lane * 13} y={18 + lane * 13} width={250 - lane * 26} height={194 - lane * 26} rx={97 - lane * 13} />)}
                    <path d="M145 18v52m7-52v52m-15-52v52" strokeDasharray="3 4" />
                    <circle cx="263" cy="117" r="7" fill="#d9f56c" stroke="#d9f56c" />
                  </g>
                </svg>
                <strong>+</strong>
                <span>EVERY SESSION STARTS SOMEWHERE.</span>
              </div>
            </div>
            <div className={styles.heroBottom}><span>CREATE A WORKOUT / SAVE IT TO YOUR COLLECTION</span><span>{String(stepIds.length).padStart(2, "0")} {stepIds.length === 1 ? "STEP" : "STEPS"} IN THE MAKING</span></div>
          </header>

          <form onSubmit={saveWorkout} className={styles.form} aria-busy={isSaving}>
            <fieldset disabled={isSaving} className={styles.formFields}>
              <legend className={styles.srOnly}>Create a workout</legend>
              <div className={styles.builderLayout}>
                <div className={styles.editor}>
                  <section className={styles.basics} id="session-basics" aria-labelledby="workout-details-heading">
                    <div className={styles.sectionHeading}>
                      <div><p className={styles.sectionIndex}>01 / THE BASICS</p><h2 id="workout-details-heading">Give it an identity<span>.</span></h2></div>
                    </div>
                    <p className={styles.sectionDescription}>A name you’ll remember. A session that feels like yours.</p>
                    <div className={styles.detailsGrid}>
                      <div className={styles.field}>
                        <label htmlFor="name">Workout name</label>
                        <input id="name" name="name" type="text" placeholder="e.g. My Tuesday intervals" maxLength={100} value={name} onChange={event => setName(event.target.value)} required />
                      </div>
                      <div className={styles.field}>
                        <label htmlFor="workoutType">Workout type</label>
                        <select id="workoutType" name="workoutType" value={workoutType} onChange={event => setWorkoutType(event.target.value)} required>
                          <option value="" disabled>Choose a type</option>
                          {workoutTypes.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}
                        </select>
                      </div>
                    </div>
                  </section>

                  <section className={styles.stepsSection} aria-labelledby="workout-steps-heading">
                    <div className={styles.sectionHeading}>
                      <div><p className={styles.sectionIndex}>02 / THE RUNNING BLOCKS</p><h2 id="workout-steps-heading">Build your session<span>.</span></h2></div>
                      <span className={styles.stepCount}>{String(stepIds.length).padStart(2, "0")} {stepIds.length === 1 ? "STEP" : "STEPS"}</span>
                    </div>
                    <p className={styles.sectionDescription}>Add each part in the order you’ll run it. Mix time and distance across steps.</p>
                    <div className={styles.stepList}>
                      {stepIds.map((stepId, index) => (
                        <WorkoutStepFields key={stepId} stepId={stepId} stepNumber={index + 1} canRemove={stepIds.length > 1} onRemove={() => removeStep(stepId)} />
                      ))}
                    </div>
                    <button type="button" onClick={addStep} className={styles.addButton}><span aria-hidden="true">+</span><span>Add another step<small>Another effort, a different target, your choice.</small></span><span aria-hidden="true">↗</span></button>
                  </section>

                  <footer className={styles.formFooter}>
                    <div><span className={styles.sectionIndex}>READY WHEN YOU ARE</span><p className={styles.footerNote}>Save this session to your collection.<br />It’ll be there for your next run.</p></div>
                    <div className={styles.footerActions}>
                      <Link href="/workouts" className={styles.cancelLink}>Cancel</Link>
                      <button type="submit" disabled={isSaving} className={styles.saveButton}>{isSaving ? "Saving…" : "Save workout"}<span aria-hidden="true">↗</span></button>
                    </div>
                  </footer>
                  {message && <p role="status" className={styles.message}>{message}</p>}
                </div>

                <aside className={styles.sidebar} aria-label="Workout outline">
                  <div className={styles.outline}>
                    <div className={styles.outlineHeading}><span>YOUR SESSION OUTLINE</span><span aria-hidden="true">↗</span></div>
                    <div className={styles.typeStamp} aria-hidden="true">{selectedType?.code ?? "—"}</div>
                    <span className={styles.outlineType}>{selectedType?.label ?? "Choose your run type"}</span>
                    <h2>{name.trim() || "Your next session"}</h2>
                    <p>{selectedType?.description ?? "A blank page. A little possibility."}</p>
                    <div className={styles.outlineDivider}><span>THE RUNNING ORDER</span><span>{String(stepIds.length).padStart(2, "0")}</span></div>
                    <ol>{stepIds.map((stepId, index) => <li key={stepId}><a href={`#workout-step-${stepId}`}><span>{String(index + 1).padStart(2, "0")}</span><span>Step {index + 1}</span><span aria-hidden="true">↗</span></a></li>)}</ol>
                    <p className={styles.outlineNote}>A reusable template, ready to choose during your daily check-in.</p>
                  </div>
                  <div className={styles.notes}><span className={styles.sectionIndex}>A NOTE ON THE PAUSES</span><h3>Two kinds of breathing room.</h3><dl><div><dt>Between repetitions</dt><dd>Recovery between efforts within a repeated step.</dd></div><div><dt>After a step</dt><dd>One rest after the entire step, including all its repetitions.</dd></div></dl></div>
                </aside>
              </div>
            </fieldset>
          </form>
          <footer className={styles.pageFooter}><span>SURU / MOVE WITH INTENTION.</span><span>YOUR TRAINING, ON YOUR TERMS.</span></footer>
        </div>
      </main>
    );
}
