ALTER TABLE daily_checkins
ADD COLUMN workout_id UUID
    REFERENCES workouts(id)
    ON DELETE SET NULL;