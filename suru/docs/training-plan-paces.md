# PB-based draft pace ranges

Pace policy version: `pb-pace-bands-v1`.
Implementation and settings: `app/lib/training-plan-paces.ts`.

These are transparent prototype estimates from entered performance data, not a
current fitness measurement, individually validated training zones, or a promise
that the goal time is achievable. No database history or AI service is used.

## Choosing a reference

- Consider entered 5 km and 10 km PBs independently. The achievement date must
  be known and between today and 180 days ago, inclusive, using the server's UTC
  reference date. Optional/older PBs can remain in the form without blocking a
  plan; they simply cannot automatically supply numeric paces.
- Select the most recently achieved eligible result. Equal dates prefer the
  directly entered 5 km result over a converted 10 km result.
- Convert a 10 km PB to a 5 km reference with the Riegel-style formula
  `T5 = T10 × (5 / 10)^1.07`. A directly entered 5 km PB needs no conversion.
- An equivalent 5 km time must be between 10 and 120 minutes for this prototype
  model. These are broad implementation support bounds, not validation that a
  particular performance or pace is plausible for the individual.
- If two eligible recent references differ by more than 20% in their equivalent
  5 km times, pause numeric pacing and ask the user to check the entries.
- The 180-day cutoff, support bounds and disagreement threshold are product
  rules, not clinically established recency or fitness thresholds.
- Never use the requested goal time to accelerate the reference. PBs are not
  automatically improved throughout the plan. Future performance feedback and
  recalibration remain separate work.

## Draft bands

Let `P` be reference 5 km seconds per kilometre. These multipliers apply to
**pace (time per distance)**, not speed; larger values mean slower running.
All are Suru prototype heuristics, not training zones validated by the sources.

| Step category | Draft range |
| --- | --- |
| Easy running | `1.25P–1.45P` |
| Long easy run | `1.30P–1.50P` |
| Recovery run / recovery jog | `1.40P–1.60P` |
| Warm-up / cool-down | `1.35P–1.55P` |
| Tempo effort | `1.08P–1.15P` |
| Interval effort | `1.00P–1.05P` |

Round range endpoints up to the next five seconds per kilometre. Interval
efforts are not set faster than the estimated 5 km reference. Step roles,
rather than their display labels, distinguish warm-ups, recovery and cool-downs.
Effort and conditions take priority over these estimates.

## API and UI

- `getTrainingPaceGuidance()` returns reference provenance, an estimated or
  unavailable status, ranges and an explanation. The source distance, time,
  achievement date and estimated 5 km time remain inspectable in the response.
- `applyWorkoutPaceTargets()` copies workouts/steps and attaches a `paceRange`.
  It never changes dates, step distances, repetitions or weekly budgets.
- The existing `targetPaceSecondsPerKm` field gets a rounded nominal midpoint
  for compatibility with the single-target workout step format. The preview
  displays the full band, not that midpoint as an exact current-fitness pace.
- Missing, undated, old, conflicting or unsupported references leave both
  numeric target and range null. The preview explains why and shows effort
  guidance. A valid plan does not require an eligible PB.
- The preview shows the selected PB reference and example bands. Single-step
  sessions show their range beside the date; structured sessions show a range
  for each warm-up, effort, recovery jog and cool-down inside session details.
- `paceGuidance.policyVersion` is returned alongside the workout generation
  policy version. Nothing is persisted or sent to external generators.

## Sources and limitations

- [Vickers and Vertosick: An empirical study of race times in recreational
  endurance runners](https://pmc.ncbi.nlm.nih.gov/articles/PMC5000509/) evaluates
  race-time prediction, including Riegel models with exponent 1.07. Its group
  findings do not validate an individual's reverse 10-to-5 km estimate or Suru's
  pace-band multipliers.
- [Greg McMillan: Six-step training system](https://www.mcmillanrunning.com/mcmillans-six-step-training-system/)
  describes performance references and different training purposes. It supports
  the general coaching context; Suru's bands are its own prototype policy.

No tests were added or run for this change, as requested. TypeScript and lint
are checked separately from the test suite.
