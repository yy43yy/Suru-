import Link from "next/link";
import { Suspense } from "react";
import WorkoutDetails from "./workout-details";
import { WorkoutDetailLoading } from "./workout-detail-view";
import styles from "./workout-detail-page.module.css";

type PageProps = {
  params: Promise<{ id: string }>;
};

async function WorkoutContent({ params }: PageProps) {
  const { id } = await params;
  return <WorkoutDetails key={id} id={id} variant="page" />;
}

export default function WorkoutDetailPage({ params }: PageProps) {
  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <nav className={styles.breadcrumb} aria-label="Workout navigation">
          <Link href="/workouts"><span aria-hidden="true">←</span> The collection</Link>
          <span>WORKOUT / SESSION DETAILS</span>
        </nav>
        <Suspense fallback={<WorkoutDetailLoading />}>
          <WorkoutContent params={params} />
        </Suspense>
        <footer className={styles.pageFooter}>
          <span>SURU / MOVE WITH INTENTION.</span>
          <Link href="/workouts">BACK TO THE COLLECTION ↗</Link>
        </footer>
      </div>
    </main>
  );
}
