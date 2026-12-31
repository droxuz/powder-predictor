-- Snow on each hill after the hour that starts at as_of. Each sync steps it forward to the end of yesterday.
CREATE TABLE hill_state (
    hill_id INT PRIMARY KEY REFERENCES hills(id) ON DELETE CASCADE,
    as_of TIMESTAMPTZ NOT NULL,
    state JSONB NOT NULL
);

-- The factors behind each score. They are null on rows scored before this migration.
ALTER TABLE powder_prediction_score
    ADD COLUMN base_cm DOUBLE PRECISION,
    ADD COLUMN fresh_cm DOUBLE PRECISION,
    ADD COLUMN part_base DOUBLE PRECISION,
    ADD COLUMN part_lift DOUBLE PRECISION,
    ADD COLUMN part_surface DOUBLE PRECISION,
    ADD COLUMN part_powder DOUBLE PRECISION,
    ADD COLUMN density DOUBLE PRECISION;
