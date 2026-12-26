"use client"

import { useEffect, useState } from "react";
import type { WorkoutSummary } from "@/app/lib/workout-summary";
import styles from "./workout-details.module.css";
import { formatDuration, formatPace } from "../workout-display";
import { formatPaceRange, type PaceRange } from "@/app/lib/training-plan-paces";
import WorkoutDetailView, { WorkoutDetailLoading, WorkoutDetailError } from "./workout-detail-view";

export type Workout = {
    id: string;
    name:string;
    workoutType: string;
    steps: WorkoutStep[];
    summary: WorkoutSummary;
    createdAt?: string;
    origin?: string;
    explanation?: string | null;
    planId?: string | null;
    planName?: string | null;
    scheduledDate?: string | null;
};

type WorkoutStep = {
    id: string;
    position: number;
    durationSeconds: number | null;
    distanceMeters: number | null;
    targetPaceSecondsPerKm: number | null;
    repetitions: number;
    recoverySeconds: number | null;
    restAfterSeconds: number | null;
    label?: string | null;
    role?: string | null;
    effort?: string | null;
    paceRange?: PaceRange | null;
  };


export default function WorkoutDetails({ id, variant = "compact" }: { id: string; variant?: "compact" | "page" }) {

    const [workout, setWorkout] = useState<Workout | null>(null);
    const [isLoading,setIsLoading] = useState(true);
    const [error,setError] = useState("");
    const [reload, setReload] = useState(0);

    useEffect(() => {
        let active = true;
        const controller = new AbortController();

        async function loadWorkout(){
            setIsLoading(true);
            setError("");
            try{
                const response = await fetch(
                    `/api/workouts/${encodeURIComponent(id)}`,
                    { signal: controller.signal }
                  );

                const data = await response.json();

                if(!response.ok){
                    throw new Error(data.error || "Unable to load workout.");
                }
                if(active){
                    setWorkout(data.workout);
                }
            }catch(error){
                if(active){
                    setError(
                        error instanceof Error
                        ? error.message
                        : "Unable to load workout."
                    );
                }
            }finally{
                if(active){
                    setIsLoading(false);
                }
            }
        }
        loadWorkout();
        return () => {
            active = false;
            controller.abort();
        };
    },[id, reload]);

    if(isLoading){
        if (variant === "page") return <WorkoutDetailLoading />;
        return <p>Loading workout...</p>;
    }

    if(error){
        if (variant === "page") return <WorkoutDetailError message={error} onRetry={() => setReload(value => value + 1)} />;
        return <p role="alert">Error: {error}</p>;
    }

    if(!workout){
        if (variant === "page") return <WorkoutDetailError message="Workout not found." onRetry={() => setReload(value => value + 1)} />;
        return <p>Workout not found.</p>;
    }

    if (variant === "page") return <WorkoutDetailView workout={workout} />;

    return(
        <section>
            <h2>{workout.name}</h2>
            <p>Type {workout.workoutType.replaceAll("_"," ")}</p>


            <section aria-label="Workout summary">
  <h3>Workout summary</h3>

  <dl className={styles.summaryGrid}>
    <div>
      <dt>Distance-based running</dt>
      <dd>
        {workout.summary.distanceBasedMeters > 0
          ? `${(
              workout.summary.distanceBasedMeters / 1000
            ).toLocaleString("en-GB", {
              maximumFractionDigits: 3,
            })} km`
          : "—"}
      </dd>
    </div>

    <div>
      <dt>Time-based running</dt>
      <dd>
        {workout.summary.timeBasedSeconds > 0
          ? formatDuration(workout.summary.timeBasedSeconds)
          : "—"}
      </dd>
    </div>

    <div>
      <dt>Recovery between repetitions</dt>
      <dd>
        {workout.summary.recoverySeconds > 0
          ? formatDuration(workout.summary.recoverySeconds)
          : "None specified"}
      </dd>
    </div>

    <div>
      <dt>Rest after steps</dt>
      <dd>
        {workout.summary.restAfterSeconds > 0
          ? formatDuration(workout.summary.restAfterSeconds)
          : "None specified"}
      </dd>
    </div>
  </dl>

  <p>
    Running time covers time-based steps. Distance-based efforts
    add running time that isn’t included in that figure.
  </p>
</section>
            <h3>Steps</h3>

            <ol>
                {workout.steps.map((step) => (
                    <li key={step.id}>
                    {step.label && <p><strong>{step.label}</strong>{step.effort ? ` · ${step.effort} effort` : ""}</p>}
                    <p>
                        Run{" "}
                        {step.durationSeconds !== null
                        ? `${step.durationSeconds} seconds`
                        : `${step.distanceMeters} metres`}
                    </p>

                    {step.targetPaceSecondsPerKm !== null && (
                        <p>
                        Target pace: {step.paceRange ? formatPaceRange(step.paceRange) : formatPace(step.targetPaceSecondsPerKm)}
                        </p>
                    )}

                    <p>Repetitions: {step.repetitions}</p>

                    {step.repetitions > 1 && step.recoverySeconds !== null && (
                        <p>
                        Recovery between repetitions: {step.recoverySeconds} seconds
                        </p>
                    )}

                    {step.restAfterSeconds !== null && (
                        <p>Rest after step: {step.restAfterSeconds} seconds</p>
                    )}
                    </li>
            ))}
    </ol>
        </section>

    )
}
