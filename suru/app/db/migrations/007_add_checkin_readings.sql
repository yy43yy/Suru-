ALTER TABLE daily_checkins
    ADD COLUMN hrv_ms DOUBLE PRECISION
        CHECK (hrv_ms > 0 AND hrv_ms < 'Infinity'::double precision),
    ADD COLUMN hrv_status TEXT
        CHECK (hrv_status IN ('balanced', 'unbalanced', 'low', 'poor')),
    ADD COLUMN hrv_metric TEXT
        CHECK (hrv_metric IN ('rmssd', 'sdnn')),
    ADD COLUMN resting_hr_bpm SMALLINT
        CHECK (resting_hr_bpm > 0),
    ADD COLUMN measurement_source VARCHAR(80)
        CHECK (char_length(btrim(measurement_source)) > 0);
