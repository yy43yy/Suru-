# Workout assessment rules

Suru computes its assessment in `app/lib/workout-assessment.ts`. The daily-summary,
check-in POST/PATCH, and chat handlers all use `assessWorkout`. The UI displays the
saved result; it does not implement a second decision matrix. Workouts are never
rewritten by assessment.

These are initial, conservative product heuristics, not a clinically validated
readiness score, diagnosis, or guarantee that a run is appropriate. Watch status
is user-entered, device-reported context rather than a measurement made by Suru.

## Decision table

The first three rows take priority. Remaining concerns accumulate into an
explanation, with any matching adjustment concern producing `adjust`.

| Saved inputs | Result |
| --- | --- |
| No check-in | `checkin_required` |
| Soreness is `pain`, even without a workout | `rest` |
| No available workout or no running steps | `workout_required` |
| Low energy, high fatigue, or significant soreness | `adjust` |
| Moderate fatigue with tempo, intervals, or long run | `adjust` |
| HRV status `low` or `poor`, with any valid workout type | `adjust` |
| HRV status `unbalanced` with tempo, intervals, or long run | `adjust` |
| HRV status `unbalanced` with moderate fatigue or another condition concern | `adjust` |
| HRV status `unbalanced` with easy/recovery and no other matching concern | `keep`, with the status acknowledged in the explanation |
| HRV status `balanced` | No added HRV concern; never cancels other concerns |
| HRV status omitted or null | Unknown and not assessed; other rules still apply |
| No matching concern | `keep`: these limited rules suggest no adjustment |

An HRV category alone never causes `rest`. Workout labels are initial proxies for
reviewing a planned session; they do not establish an individual's relative
intensity. Prescribed distance-based and time-based running are described
separately; there is no universal mileage or duration threshold.

## Watch categories and raw values

The supported labels match watch-reported categories. Garmin describes Balanced
as a seven-day average within a personal baseline, Unbalanced as above or below
that baseline, Low as well below it, and Poor using age-related reference values.
These categories are not interchangeable, and an absent status is not Balanced.
See the [Garmin HRV status manual](https://www8.garmin.com/manuals/webhelp/GUID-D3C2D1F9-D2C0-404D-9372-7B2D57459BF8/EN-US/GUID-9282196F-D969-404D-B678-F48A13D8D0CB.html).
That documentation explains the watch labels; it does not validate Suru's exact
workout decision table above. If a device does not provide a matching category,
leave status unspecified rather than deriving one from its raw number.

Raw HRV in milliseconds, resting heart rate in BPM, measurement method, and source
remain stored context only. Suru neither derives status from these numbers nor
calculates a personal baseline. Sleep and recent logged mileage also remain
context and do not independently change the matrix.

## Persistence and UI

- The existing nullable HRV columns and API field names remain unchanged; this
  integration requires no new database migration.
- POST defaults missing watch fields to null. PATCH preserves omitted readings;
  explicit null clears the value. Assessment is calculated from the returned
  saved row, not from a stale submitted value.
- HRV status is visible on check-in. Raw HRV/method/source are under Additional
  watch details. Changing any watch field marks the form unsaved and hides the
  previous assessment until it is saved or the change is reverted.
- The saved assessment acknowledges the reported status. Missing status is shown
  as Not provided, including for older check-ins.

## Chat and verification

Chat receives the saved `hrvStatus`, current workout context and shared assessment.
Raw watch values and source information are not added to the AI context. The
prompt asks the assistant to explain the supplied result without overriding it,
use the latest saved context over earlier conversation, and avoid treating
Unbalanced as necessarily Low. Token limits and request counts are unchanged.
Prompt instructions do not guarantee model behaviour; evaluating generated advice
remains separate work.

```powershell
npm run test:assessment
npm run test:readings
npm run test:checkin-responses
npm run test:hrv
```

The HRV integration tests execute the real handlers with stateful fake database
rows and a mocked OpenAI client. They cover saved status, omitted versus cleared
status, rule priorities, response consistency, and the exact AI context and token
settings. No personal records are inserted and no paid model calls are required.
