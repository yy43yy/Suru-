import { createHash } from "node:crypto";
import type { GeneratedTrainingPlan } from "./training-plan-generator";

// A deterministic comparison value, not an authentication token. Saving rebuilds
// the plan on the server and compares it to the preview the user reviewed.
export function trainingPlanFingerprint(plan: GeneratedTrainingPlan): string {
  return createHash("sha256").update(JSON.stringify(plan)).digest("hex");
}
