export type HrvStatus = "balanced" | "unbalanced" | "low" | "poor";
export type HrvMetric = "rmssd" | "sdnn";

export const HRV_STATUS_LABELS: Record<HrvStatus, string> = {
  balanced: "Balanced",
  unbalanced: "Unbalanced",
  low: "Low",
  poor: "Poor",
};

export function formatHrvStatus(status: HrvStatus | null | undefined): string {
  return status == null ? "Not provided" : HRV_STATUS_LABELS[status];
}

export type CheckinReadings = {
  hrvMs: number | null;
  hrvStatus: HrvStatus | null;
  hrvMetric: HrvMetric | null;
  restingHrBpm: number | null;
  measurementSource: string | null;
};

export type ReadingFieldsProvided = Record<keyof CheckinReadings, boolean>;

type ReadingsValidation =
  | { ok: true; values: CheckinReadings; provided: ReadingFieldsProvided }
  | { ok: false; error: string };

// These are data-entry/storage checks, not physiological reference ranges.
export function validateCheckinReadings(body: Record<string, unknown>): ReadingsValidation {
  const hrvMs = body.hrvMs ?? null;
  const hrvStatus = body.hrvStatus ?? null;
  const hrvMetric = body.hrvMetric ?? null;
  const restingHrBpm = body.restingHrBpm ?? null;
  const rawSource = body.measurementSource ?? null;

  if (hrvMs !== null && (typeof hrvMs !== "number" || !Number.isFinite(hrvMs) || hrvMs <= 0)) {
    return { ok: false, error: "HRV must be a positive number in milliseconds or null." };
  }
  if (hrvStatus !== null && (typeof hrvStatus !== "string" || !["balanced", "unbalanced", "low", "poor"].includes(hrvStatus))) {
    return { ok: false, error: "HRV status must be balanced, unbalanced, low, poor, or null." };
  }
  if (hrvMetric !== null && (typeof hrvMetric !== "string" || !["rmssd", "sdnn"].includes(hrvMetric))) {
    return { ok: false, error: "HRV method must be rmssd, sdnn, or null." };
  }
  if (restingHrBpm !== null && (typeof restingHrBpm !== "number" || !Number.isInteger(restingHrBpm) || restingHrBpm <= 0 || restingHrBpm > 32767)) {
    return { ok: false, error: "Resting heart rate must be a whole number between 1 and 32767 BPM or null." };
  }
  if (rawSource !== null && (typeof rawSource !== "string" || rawSource.trim().length > 80)) {
    return { ok: false, error: "Reading source must be text of up to 80 characters or null." };
  }

  return {
    ok: true,
    values: {
      hrvMs,
      hrvStatus: hrvStatus as HrvStatus | null,
      hrvMetric: hrvMetric as HrvMetric | null,
      restingHrBpm,
      measurementSource: typeof rawSource === "string" ? rawSource.trim() || null : null,
    },
    provided: {
      hrvMs: Object.hasOwn(body, "hrvMs"),
      hrvStatus: Object.hasOwn(body, "hrvStatus"),
      hrvMetric: Object.hasOwn(body, "hrvMetric"),
      restingHrBpm: Object.hasOwn(body, "restingHrBpm"),
      measurementSource: Object.hasOwn(body, "measurementSource"),
    },
  };
}

// PostgreSQL values are normalized to JSON numbers and explicit nulls.
export function checkinReadingsFromRow(row: Record<string, unknown>): CheckinReadings {
  return {
    hrvMs: row.hrv_ms == null ? null : Number(row.hrv_ms),
    hrvStatus: (row.hrv_status ?? null) as HrvStatus | null,
    hrvMetric: (row.hrv_metric ?? null) as HrvMetric | null,
    restingHrBpm: row.resting_hr_bpm == null ? null : Number(row.resting_hr_bpm),
    measurementSource: (row.measurement_source ?? null) as string | null,
  };
}
