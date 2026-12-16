CREATE TABLE workout_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    workout_id UUID NOT NULL
        REFERENCES workouts(id) ON DELETE CASCADE,

    position INTEGER NOT NULL
        CHECK (position > 0),

    duration_seconds INTEGER
        CHECK (duration_seconds > 0),

    distance_meters INTEGER
        CHECK (distance_meters > 0),

    target_pace_seconds_per_km INTEGER
        CHECK (target_pace_seconds_per_km > 0),

    repetitions INTEGER NOT NULL DEFAULT 1
        CHECK (repetitions > 0),

    recovery_seconds INTEGER
        CHECK (recovery_seconds > 0),

    rest_after_seconds INTEGER
        CHECK (rest_after_seconds > 0),

    UNIQUE (workout_id, position),

    CHECK (
        (
            duration_seconds IS NOT NULL
            AND distance_meters IS NULL
        )
        OR
        (
            duration_seconds IS NULL
            AND distance_meters IS NOT NULL
        )
    )
);