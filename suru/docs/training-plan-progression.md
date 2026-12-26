# Draft weekly distance progression

Policy version: `mixed-workout-drafts-v2`.
Defaults live in `app/lib/training-plan-policy.ts`. This is a prototype distance
budgeting policy, not a validated individual training prescription or a promise
that a target time is achievable.

## Inputs and scope

- Use only the runner's entered weekly distance, current running days, requested
  frequency, availability, goal type and deadline. No database-history query or
  AI call is made.
- Plans begin next Monday, with at least one full Monday–Sunday week. The goal
  date is excluded from training dates and the weekly distance budgets.
- Keep full-week frequency at the lower of current and requested running days.
- PBs and target times do not automatically increase training volume. Eligible
  dated PBs now provide draft pace ranges through the separate
  [pace policy](training-plan-paces.md); finish-time feasibility is unimplemented.
- Every week's selected dates receive workout drafts. Easy, recovery, long,
  tempo and interval roles use the existing workout/step fields, plus draft-only
  labels, effort descriptions and an explanation. Eligible PBs provide numeric
  pace ranges, otherwise the same workouts retain effort-only guidance.
- A largest-remainder allocation keeps each week's running distance exact in
  whole metres. All warm-up, recovery-jog and cool-down distances count towards
  that budget. Empty weeks produce no workouts.
- The preview endpoint returns the full `workouts` array and retains the earlier
  first-week fields for compatibility. The page displays each workout distance
  beside its selected date. These are in-memory drafts, not saved workouts.

## Default rules

1. Week one keeps the existing starting target, including any reduction for
   fewer requested runs.
2. With fewer than four full weeks, hold the starting budget outside the taper.
   A short deadline does not compress a full build cycle.
3. Otherwise build weeks add up to 5% to the last build-level distance, with a
   ceiling of 120% of the starting budget. Frequency does not increase. Eligible
   quality-session weeks hold the previous build-level distance instead of
   stacking an increase on the new tempo/interval structure.
4. Every fourth calendar week is a recovery week unless taper takes priority.
   Recovery uses 80% of the preceding build level. The next build week returns
   to that previous level, without stacking an additional increase.
5. After week one, any calendar week overlapping the final seven days before
   the goal becomes a taper week at 50% of the preceding build level. A midweek
   goal may therefore create two taper calendar sections, starting up to
   thirteen days before the goal. A one-week plan retains its foundation week.
6. The existing baseline calculation already prorates partial weeks and
   restricted availability. Apply the phase multiplier once, then round down to
   whole metres. Reject budgets too small for the selected number of runs.
7. Preserve empty weeks with zero distance. The date selector consumes each
   target's run count and continues respecting availability and the long-run
   preference.

## Workout roles and steps

- Full foundation/build weeks with at least two runs may contain one long easy
  run. Prefer the selected long-run preference, otherwise use the latest slot
  satisfying the spacing rule. Its allocation weight is 1.1 versus 1 for other
  sessions: a modestly larger share, not an estimate of a personal longest-run
  limit. No longest-run history is loaded or inferred.
- For time goals, every second build week can consider a quality session from
  week three onward, provided there are at least three runs in a full week.
  Returning from recovery takes priority and does not add quality work that
  week. Proposed quality sessions alternate tempo and intervals. Completion
  goals do not automatically receive these sessions.
- All long runs are reserved first, including future weeks. Long/quality dates
  must be at least two calendar days apart across week boundaries. At most one
  quality session is selected per week. Infeasible sessions remain easy, with a
  reason attached to the generated workout explanation.
- Recovery weeks contain easy-effort recovery runs; taper weeks contain easy
  runs. Neither receives a long or quality run. Partial weeks also stay easy.
- A tempo draft contains easy warm-up, one controlled tempo segment and easy
  cool-down. The segment uses 30% of its session distance, rounded down to 50 m,
  bounded between 1 km and 3 km. Warm-up and cool-down each need at least 1 km;
  a session needs at least 3 km to use this recipe.
- An interval draft uses four efforts, capped at 400 m each. Efforts share up
  to 25% of the session distance and are rounded down to 50 m; each must be at
  least 200 m. Easy-jog recovery distance is half an effort, rounded down to
  50 m, between efforts only. Remaining distance is split across easy warm-up
  and cool-down of at least 1 km each. The steps are expanded explicitly,
  with repetitions set to one, so recovery running is included exactly once.
- If an allotted session cannot fit a recipe, keep it easy. Runtime checks
  enforce positive whole-metre steps, database-compatible step sizes, unique
  dates, per-session totals, and the exact weekly total.
- The preview provides expandable session steps, placement explanations and
  PB-derived pace ranges when available. Personal long-run limits, finish-time
  feasibility, current injury status and adaptation from completed sessions
  are not assessed here.

The numerical defaults and phase placement are Suru product heuristics. The
sources below support general principles; they do not validate this exact
sequence, the 5% increase, 20% cap, four-week cycle, or its suitability for any
individual. No injury-risk threshold or guaranteed performance outcome is
inferred from these settings. The session-count, spacing, allocation weights and
workout recipes above are also prototype constraints, not validated individual
thresholds. Quality-session weeks hold volume, but the weekly total alone is
not a complete measure of workload. Frequency progression remains unimplemented.

## Rationale and sources

- [World Athletics: Be your own coach](https://www.worldathletics.org/en/news/mara-yamauchi-guide-be-your-own-coach)
  discusses adaptation, recovery and changing training dimensions separately.
- [Effects of tapering on performance in endurance athletes: systematic review
  and meta-analysis](https://pubmed.ncbi.nlm.nih.gov/37163550/) examines tapering
  and performance. Its athlete populations and studied protocols do not make
  Suru's calendar-week implementation individually validated.
- [Systematic review of training-load changes and running-related
  injuries](https://pmc.ncbi.nlm.nih.gov/articles/PMC6253751/) found limited
  evidence for universal progression thresholds. Do not label a fixed weekly
  percentage as a proven safety rule.
- [NSCA: Sample 5K training plan](https://www.nsca.com/education/articles/kinetic-select/sample-5k-training-plan-for-runners/)
  provides coaching context for session variety. Suru does not reproduce its
  programme; its own numerical recipes still require individual review.

Tests were not added or run for this change, as requested.
