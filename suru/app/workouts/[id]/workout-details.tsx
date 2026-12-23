"use client"

import { useEffect, useState } from "react";

type Workout = {
    id: string;
    name:string;
    workoutType: string;
    steps: WorkoutStep[];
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