-- Additive migration: existing manual workouts and training logs are preserved.
ALTER TABLE workouts
  ADD COLUMN origin TEXT NOT NULL DEFAULT 'manual' CHECK (origin IN ('manual', 'training_plan')),
  ADD COLUMN explanation TEXT;

ALTER TABLE workout_steps
  ADD COLUMN label TEXT,
  ADD COLUMN step_role TEXT CHECK (step_role IN ('warmup', 'main', 'recovery', 'cooldown')),
  ADD COLUMN effort TEXT CHECK (effort IN ('easy', 'tempo', 'interval')),
  ADD COLUMN pace_fast_seconds_per_km INTEGER CHECK (pace_fast_seconds_per_km > 0),
  ADD COLUMN pace_slow_seconds_per_km INTEGER CHECK (pace_slow_seconds_per_km > 0),
  ADD CONSTRAINT workout_steps_pace_range CHECK (
    (pace_fast_seconds_per_km IS NULL AND pace_slow_seconds_per_km IS NULL)
    OR (
      pace_fast_seconds_per_km IS NOT NULL AND pace_slow_seconds_per_km IS NOT NULL
      AND pace_fast_seconds_per_km <= pace_slow_seconds_per_km
      AND target_pace_seconds_per_km IS NOT NULL
      AND target_pace_seconds_per_km BETWEEN pace_fast_seconds_per_km AND pace_slow_seconds_per_km
    )
  );

CREATE TABLE training_plans (
  id UUID PRIMARY KEY,
  creation_key UUID NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 100),
  reference_date DATE NOT NULL,
  start_date DATE NOT NULL,
  target_date DATE NOT NULL,
  input_snapshot JSONB NOT NULL,
  pace_guidance JSONB NOT NULL,
  planning_policy_version TEXT NOT NULL,
  preview_fingerprint TEXT NOT NULL CHECK (preview_fingerprint ~ '^[0-9a-f]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (start_date > reference_date AND EXTRACT(ISODOW FROM start_date) = 1),
  CHECK (target_date >= start_date + 7 AND target_date <= start_date + 364)
);

CREATE TABLE training_plan_weeks (
  id UUID PRIMARY KEY,
  plan_id UUID NOT NULL REFERENCES training_plans(id) ON DELETE CASCADE,
  week_number INTEGER NOT NULL CHECK (week_number BETWEEN 1 AND 52),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  phase TEXT NOT NULL CHECK (phase IN ('foundation', 'build', 'recovery', 'taper')),
  quality_workout_type TEXT CHECK (quality_workout_type IN ('tempo', 'intervals')),
  run_count INTEGER NOT NULL CHECK (run_count BETWEEN 0 AND 7),
  total_distance_meters BIGINT NOT NULL CHECK (total_distance_meters >= 0),
  explanation TEXT NOT NULL,
  UNIQUE (plan_id, week_number),
  CHECK (end_date BETWEEN start_date AND start_date + 6),
  CHECK ((run_count = 0 AND total_distance_meters = 0) OR (run_count > 0 AND total_distance_meters >= run_count))
);

CREATE TABLE planned_workouts (
  id UUID PRIMARY KEY,
  plan_week_id UUID NOT NULL REFERENCES training_plan_weeks(id) ON DELETE CASCADE,
  workout_id UUID NOT NULL UNIQUE REFERENCES workouts(id) ON DELETE RESTRICT,
  scheduled_date DATE NOT NULL,
  is_preferred_long_run_day BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'completed', 'skipped')),
  UNIQUE (plan_week_id, scheduled_date)
);

CREATE INDEX training_plans_created_at_idx ON training_plans (created_at DESC, id DESC);
CREATE INDEX planned_workouts_date_idx ON planned_workouts (scheduled_date, plan_week_id);
CREATE INDEX workouts_origin_created_at_idx ON workouts (origin, created_at DESC);
