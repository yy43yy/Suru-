import Link from "next/link";
import { Suspense } from "react";
import WorkoutDetails from "./workout-details";

type PageProps = {
  params: Promise<{ id: string }>;
};

async function WorkoutContent({ params }: PageProps) {
  const { id } = await params;

  return <WorkoutDetails key={id} id={id} />;
}

export default function WorkoutDetailPage({ params }: PageProps) {
  return (
    <main>
      <Link href="/workouts">Back to workouts</Link>

      <h1>Workout details</h1>

      <Suspense fallback={<p>Loading workout page...</p>}>
        <WorkoutContent params={params} />
      </Suspense>
    </main>
  );
}