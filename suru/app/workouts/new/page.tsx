"use client"

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "./workout-form.module.css";
import WorkoutStepFields from "./workout-step-fields";
import { readWorkoutSteps } from "./workout-form-values";

export default function NewWorkoutPage() {
    const [stepIds, setStepIds] = useState<number[]>([1]);
    const nextStepId = useRef(2);
    const router = useRouter();
    const [isSaving, setIsSaving] = useState(false);
    const [message, setMessage] = useState("");
    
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
      <main className={styles.page}>
        <Link href="/workouts" className={styles.backLink}>
          <span aria-hidden="true">←</span> Back to workouts
        </Link>

        <header className={styles.intro}>
          <p className={styles.eyebrow}>WORKOUT BUILDER</p>
          <h1>Create a workout</h1>
          <p>A little structure for your next run. Build it one step at a time.</p>
        </header>

        <form onSubmit={saveWorkout} className={styles.form}>
          <fieldset disabled={isSaving} className={styles.formFields}>
            <section className={styles.card} aria-labelledby="workout-details-heading">
              <div className={styles.sectionHeading}>
                <span className={styles.sectionNumber} aria-hidden="true">01</span>
                <div>
                  <h2 id="workout-details-heading">Workout details</h2>
                  <p>Give your session a name and a purpose.</p>
                </div>
              </div>

              <div className={styles.detailsGrid}>
                <p className={styles.field}>
                  <label htmlFor="name">Workout name</label>
                  <input
                    id="name"
                    name="name"
                    type="text"
                    placeholder="e.g. My Tuesday intervals"
                    maxLength={100}
                    required
                  />
                </p>
                <p className={styles.field}>
                  <label htmlFor="workoutType">Workout type</label>
                  <select id="workoutType" name="workoutType" defaultValue="" required>
                    <option value="" disabled>Choose a type</option>
                    <option value="recovery">Recovery</option>
                    <option value="easy">Easy</option>
                    <option value="tempo">Tempo</option>
                    <option value="intervals">Intervals</option>
                    <option value="long_run">Long run</option>
                  </select>
                </p>
              </div>
            </section>

            <section className={styles.stepsSection} aria-labelledby="workout-steps-heading">
              <div className={styles.stepsHeader}>
                <div className={styles.sectionHeading}>
                  <span className={styles.sectionNumber} aria-hidden="true">02</span>
                  <div>
                    <h2 id="workout-steps-heading">Build your session</h2>
                    <p>Add each part in the order you’ll run it.</p>
                  </div>
                </div>
                <span className={styles.stepCount}>
                  {stepIds.length} {stepIds.length === 1 ? "step" : "steps"}
                </span>
              </div>

              <div className={styles.stepList}>
                {stepIds.map((stepId, index) => (
                  <WorkoutStepFields
                    key={stepId}
                    stepId={stepId}
                    stepNumber={index + 1}
                    canRemove={stepIds.length > 1}
                    onRemove={() => removeStep(stepId)}
                  />
                ))}
              </div>

              <button type="button" onClick={addStep} className={styles.addButton}>
                <span aria-hidden="true">+</span> Add a step
              </button>
            </section>

            <footer className={styles.formFooter}>
              <p className={styles.footerNote}>
                Save this workout to your library and come back to it anytime.
              </p>
              <div className={styles.footerActions}>
                <Link href="/workouts" className={styles.cancelLink}>Cancel</Link>
                <button type="submit" disabled={isSaving} className={styles.saveButton}>
                  {isSaving ? "Saving..." : "Save workout"}
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </footer>
          </fieldset>

          {message && <p role="status" className={styles.message}>{message}</p>}
        </form>
      </main>
    );
}
