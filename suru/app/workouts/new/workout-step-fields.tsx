"use client";

import { useState } from "react";
import styles from "./workout-form.module.css";

type WorkoutStepFieldsProps = {
  stepId: number;
  stepNumber: number;
  canRemove: boolean;
  onRemove: () => void;
};

function TimeFields({
  prefix, label, showHours = false,
}: {
  prefix: string;
  label: string;
  showHours?: boolean;
}) {
  const units = showHours
    ? (["hours", "minutes", "seconds"] as const)
    : (["minutes", "seconds"] as const);

  return (
    <fieldset className={styles.timeGroup}>
      <legend>{label}</legend>
      <div className={styles.timeInputs}>
        {units.map((unit) => (
          <label
            key={unit}
            htmlFor={`${prefix}.${unit}`}
            className={styles.unitField}
          >
            <span className={styles.srOnly}>
              {unit === "hours" ? "Hours" : unit === "minutes" ? "Minutes" : "Seconds"}
            </span>
            <input
              id={`${prefix}.${unit}`}
              name={`${prefix}.${unit}`}
              type="number"
              inputMode="numeric"
              min="0"
              max={unit === "seconds" || (unit === "minutes" && showHours)
                ? 59 : unit === "hours" ? 596523 : 35791394}
              step="1"
              placeholder="0"
            />
            <span aria-hidden="true">
              {unit === "hours" ? "hr" : unit === "minutes" ? "min" : "sec"}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function WorkoutStepFields({
  stepId, stepNumber, canRemove, onRemove,
}: WorkoutStepFieldsProps) {
  const [targetType, setTargetType] = useState<"time" | "distance">("time");
  const [repetitions, setRepetitions] = useState("1");
  const prefix = `steps.${stepId}`;

  return (
    <fieldset className={styles.step} id={`workout-step-${stepId}`}>
      <legend className={styles.srOnly}>Step {stepNumber}</legend>
      <div className={styles.stepHeader}>
        <div className={styles.stepIdentity}>
          <span className={styles.stepNumber} aria-hidden="true">{String(stepNumber).padStart(2, "0")}</span>
          <div><span className={styles.blockLabel}>RUNNING BLOCK</span><h3>Step {stepNumber}</h3></div>
        </div>
        <button type="button" className={styles.removeButton} onClick={onRemove} disabled={!canRemove} aria-label={`Remove step ${stepNumber}`}><span aria-hidden="true">×</span> Remove</button>
      </div>
      <div className={styles.stepBody}>
        <div className={styles.targetRow}>
          <p className={styles.field}>
            <label htmlFor={`step-${stepId}-targetType`}>Run by</label>
            <select
              id={`step-${stepId}-targetType`}
              value={targetType}
              onChange={(event) => setTargetType(event.target.value as "time" | "distance")}
            >
              <option value="time">Time</option>
              <option value="distance">Distance</option>
            </select>
          </p>

          {targetType === "time" ? (
            <TimeFields prefix={`${prefix}.duration`} label="Duration" showHours />
          ) : (
            <div className={styles.field}>
              <label htmlFor={`step-${stepId}-distanceKm`}>Distance (km)</label>
              <div className={styles.inputWithUnit}>
                <input
                  id={`step-${stepId}-distanceKm`}
                  name={`${prefix}.distanceKm`}
                  type="number"
                  inputMode="decimal"
                  min="0.001"
                  max="2147483.647"
                  step="0.001"
                  placeholder="e.g. 0.4 or 5"
                  required
                />
                <span aria-hidden="true">km</span>
              </div>
            </div>
          )}
        </div>

        <div className={styles.optionsGrid}>
          <p className={styles.field}>
            <label htmlFor={`step-${stepId}-repetitions`}>Repetitions</label>
            <input
              id={`step-${stepId}-repetitions`}
              name={`${prefix}.repetitions`}
              type="number"
              min="1"
              max="2147483647"
              step="1"
              value={repetitions}
              onChange={(event) => setRepetitions(event.target.value)}
              required
            />
          </p>

          <TimeFields prefix={`${prefix}.pace`} label="Target pace per km (optional)" />
        </div>

        <div className={styles.additionalGrid}>
          {Number(repetitions) > 1 && (
            <TimeFields
              prefix={`${prefix}.recovery`}
              label="Recovery between repetitions (optional)"
            />
          )}
          <TimeFields prefix={`${prefix}.restAfter`} label="Rest after this step (optional)" />
        </div>
      </div>
    </fieldset>
  );
}
