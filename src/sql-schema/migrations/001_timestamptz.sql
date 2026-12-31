-- Forecast hours were stored as Toronto wall-clock time with no zone. Store real instants instead.

-- 02:00 to 02:59 does not exist on the March clock change and would collide with 03:00.
DELETE FROM hill_conditions
WHERE (timestamp AT TIME ZONE 'America/Toronto') AT TIME ZONE 'America/Toronto' <> timestamp;

DELETE FROM powder_prediction_score
WHERE (timestamp AT TIME ZONE 'America/Toronto') AT TIME ZONE 'America/Toronto' <> timestamp;

ALTER TABLE hill_conditions
    ALTER COLUMN timestamp TYPE TIMESTAMPTZ USING timestamp AT TIME ZONE 'America/Toronto';

ALTER TABLE powder_prediction_score
    ALTER COLUMN timestamp TYPE TIMESTAMPTZ USING timestamp AT TIME ZONE 'America/Toronto';
