CREATE TABLE workouts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name TEXT NOT NULL
        CHECK (char_length(trim(name)) BETWEEN 1 AND 100),

    workout_type TEXT NOT NULL
        CHECK (
            workout_type IN (
                'recovery',
                'easy',
                'tempo',
                'intervals',
                'long_run'
            )
        ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);