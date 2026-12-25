"use client"

import { useEffect, useState } from "react";
import type { WorkoutSummary } from "@/app/lib/workout-summary";
import styles from "./workout-details.module.css";

type Workout = {
    id: string;
    name:string;
    workoutType: string;
    steps: WorkoutStep[];
    summary: WorkoutSummary;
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
  };


function formatPace(secondsPerKm:number):string {
    const minutes = Math.floor(secondsPerKm / 60);
    const seconds = secondsPerKm % 60;

    return `${minutes}:${seconds.toString().padStart(2,"0")} min/km`;
  }


  function formatDuration(totalSeconds: number): string {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
  
    const parts: string[] = [];
  
    if (hours > 0) parts.push(`${hours} hr`);
    if (minutes > 0) parts.push(`${minutes} min`);
    if (seconds > 0) parts.push(`${seconds} sec`);
  
    return parts.join(" ") || "0 sec";
  }
export default function WorkoutDetails({ id }: { id: string } ) {

    const [workout, setWorkout] = useState<Workout | null>(null);
    const [isLoading,setIsLoading] = useState(true);
    const [error,setError] = useState("");

    useEffect(() => {
        let active = true;
        
        async function loadWorkout(){
            try{
                const response = await fetch(
                    `/api/workouts/${encodeURIComponent(id)}`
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
        };
    },[id]);

    if(isLoading){
        return <p>Loading workout...</p>;
    }

    if(error){
        return <p role="alert">Error: {error}</p>;
    }

    if(!workout){
        return <p>Workout not found.</p>;
    }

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
                    <p>
                        Run{" "}
                        {step.durationSeconds !== null
                        ? `${step.durationSeconds} seconds`
                        : `${step.distanceMeters} metres`}
                    </p>

                    {step.targetPaceSecondsPerKm !== null && (
                        <p>
                        Target pace: {formatPace(step.targetPaceSecondsPerKm)}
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