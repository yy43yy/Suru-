# Saved training plans

## User flow

1. Open Plans → Create a training plan.
2. Generate and review the preview, including all weeks, workouts and pace ranges.
3. Enter a plan name and choose **Save plan and workouts**.
4. Reopen it from Plans after a refresh or later visit.
5. Choose a session from the saved plan, or choose the plan under **Choose from**
   on Daily check-in. Choosing fills the intended workout; it does not save a
   check-in or create a completed training log.

## Storage

Migration: `app/db/migrations/008_save_training_plans.sql`.
Apply to a configured database with `npm run db:migrate:plans`. The migration is
atomic and recorded in `suru_schema_migrations`; repeating it is a no-op.
Existing manual workouts, check-ins and completed training records are retained.

```text
training_plans
  └ training_plan_weeks
      └ planned_workouts ─ workouts ─ workout_steps
```

- A plan retains its name, creation/reference/start/goal dates, validated input
  snapshot, pace-reference snapshot and generation policy version.
- Week rows retain target counts, distances, phase, proposed quality type and
  explanation. Reading a saved plan never recalculates these using newer rules.
- Each generated session receives its own workout record (`origin =
  training_plan`). Manual workouts retain their default `manual` origin. The
  ordinary workout library lists manual workouts; saved sessions are grouped
  beneath their plans rather than filling the library with duplicates.
- Scheduled links retain the date, long-run preference and planned status.
- Step rows retain labels, role, effort, full pace bounds, nominal target pace,
  repetitions and recovery/rest fields. Workout explanations are stored too.
- No `training_sessions` rows are created. Completion tracking, editing saved
  plans, plan deletion and archiving remain separate features.

## Preview consistency and retries

Preview and save share `generateTrainingPlan()`. The server attaches a
deterministic SHA-256 fingerprint to the preview. On save it validates the
original input and reference date, rebuilds the result and compares the
fingerprint before writing anything. Changed rules or a previous-day preview
require another review; no changed plan is silently substituted.

The fingerprint is a comparison value, not authentication. This app retains its
existing single-user/shared-journal access model.

A browser-generated creation key is unique in the database. Repeating an
identical save returns the already-saved plan. A key reused with a different
name or fingerprint returns 409. A concurrent duplicate transaction rolls back
and resolves to the saved record. The transaction writes the plan, weeks,
workouts, steps and scheduled links together using bulk parameterized inserts.

Plans are limited to 52 training weeks to bound generation and save size. The
plan list currently returns the latest 100 plans; a saved plan's direct URL
continues working independently of that list.

## Endpoints

- `POST /api/training-plans/preview`: original preview plus `previewFingerprint`.
- `POST /api/training-plans`: `{name, creationKey, referenceDate,
  previewFingerprint, input}` → 201 with `{plan: {id, name}}`; identical retry →
  200. Validation failures use 400/422; stale/mismatched previews use 409.
- `GET /api/training-plans`: saved-plan summaries.
- `GET /api/training-plans/[id]`: the stored weeks and complete session steps.
- `GET /api/workouts`: manual library. `?planId=<uuid>` lists that plan's
  sessions; `?planId=manual` explicitly selects the library. An optional
  `selectedId` keeps a saved check-in's selected workout available; without an
  explicit source, its plan is inferred. Individual plans return all their
  sessions, beyond the library's normal 100-record limit.
- `GET /api/workouts/[id]`: existing details plus saved-plan provenance and
  richer step metadata. Manual workouts continue using their existing fields.

The saved-plan and workout-detail links use
`/checkin?workoutId=<uuid>&date=YYYY-MM-DD`. A Suspense boundary handles the
query-aware route. Existing check-in save/update behavior and workout assessment
remain unchanged.
