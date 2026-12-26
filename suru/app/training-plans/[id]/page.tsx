import { Suspense } from "react";
import SavedPlanView from "./saved-plan-view";

async function PlanContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SavedPlanView id={id} />;
}

export default function SavedPlanPage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<p>Loading your plan…</p>}><PlanContent params={params} /></Suspense>;
}
