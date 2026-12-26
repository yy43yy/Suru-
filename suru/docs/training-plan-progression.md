# Draft weekly distance progression

Policy version: `distance-progression-v1`.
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
- PBs and target times do not automatically increase training volume. Pace
  selection and finish-time feasibility remain unimplemented.
- Only week one's workouts are currently generated, as equal-distance easy-run
  drafts. Later weeks display budgets and selected dates, not generated workouts.

## Default rules

1. Week one keeps the existing starting target, including any reduction for
   fewer requested runs.
2. With fewer than four full weeks, hold the starting budget outside the taper.
   A short deadline does not compress a full build cycle.
3. Otherwise build weeks add up to 5% to the last build-level distance, with a
   ceiling of 120% of the starting budget. Frequency does not increase.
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

The numerical defaults and phase placement are Suru product heuristics. The
sources below support general principles; they do not validate this exact
sequence, the 5% increase, 20% cap, four-week cycle, or its suitability for any
individual. No injury-risk threshold or guaranteed performance outcome is
inferred from these settings. Adding quality sessions or increasing frequency
will require revisiting the volume-only policy.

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

Tests were not added or run for this change, as requested.
