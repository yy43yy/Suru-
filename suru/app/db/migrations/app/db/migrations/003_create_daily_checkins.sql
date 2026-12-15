CREATE TABLE daily_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  checkin_date DATE NOT NULL UNIQUE,

  sleep_minutes SMALLINT
    CHECK (sleep_minutes BETWEEN 0 AND 1440),

  energy TEXT NOT NULL
    CHECK (energy IN ('low', 'normal', 'high')),

  fatigue TEXT NOT NULL
    CHECK (fatigue IN ('low', 'moderate', 'high')),

  soreness TEXT NOT NULL
    CHECK (soreness IN ('none', 'mild', 'significant', 'pain')),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);