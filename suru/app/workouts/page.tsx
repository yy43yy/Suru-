"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type WorkoutSummary = {
    id: string;
    name: string;
    workoutType: string;
    stepCount: number;
    createdAt: string;
  };


export default function WorkoutsPage() {

    const [workouts, setWorkouts] = useState<WorkoutSummary[]>([]);
    const[isLoading, setIsLoading] = useState(true);
    const[error, setError] = useState("");

    useEffect(() => {
        let active = true;

        async function loadWorkouts() {
            try{
                const response = await fetch("/api/workouts");
                const data = await response.json();

                if(!response.ok){
                    throw new Error(data.error || "Unable to load workouts.");
                }

                if(active){
                    setWorkouts(data.workouts);
                }
            } catch(error){
                if(active){
                    setError(
                        error instanceof Error
                          ? error.message
                          : "Unable to load workouts."
                    );
                }
            } finally{
                if(active){
                    setIsLoading(false);
                }
            }
        }
        loadWorkouts();
        return () => {
            active = false;
        };
    },[]);
                

    return (
        <main>
          <h1>Workouts</h1>
          <Link href="/workouts/new">Create workout</Link>
          <p>Your saved workout templates.</p>
    
          {isLoading ? (
            <p>Loading workouts...</p>
          ) : error ? (
            <p role="alert">{error}</p>
          ) : workouts.length === 0 ? (
            <p>No saved workouts yet.</p>
          ) : (
            <ul>
              {workouts.map((workout) => (
                <li key={workout.id}>
                  <Link href={`/workouts/${workout.id}`}>
                    {workout.name}
                  </Link>
                  <p>
                    {workout.workoutType.replaceAll("_", " ")}
                    {" · "}
                    {workout.stepCount} steps
                  </p>
                </li>
              ))}
            </ul>
          )}
        </main>
      );
    }