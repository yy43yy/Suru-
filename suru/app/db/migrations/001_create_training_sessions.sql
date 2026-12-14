CREATE TABLE training_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  training_date DATE NOT NULL,

  distance_meters INTEGER NOT NULL
    CHECK (distance_meters > 0),

  duration_seconds INTEGER NOT NULL
    CHECK (duration_seconds > 0),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);