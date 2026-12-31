-- One day score per hill for each day of past winters. season is the year the winter starts in,
-- and season_day counts from 0 on November 1. Written by scripts/season-model.ts.
CREATE TABLE season_scores (
    hill_id INT NOT NULL REFERENCES hills(id) ON DELETE CASCADE,
    season SMALLINT NOT NULL,
    season_day SMALLINT NOT NULL,
    score DOUBLE PRECISION NOT NULL CHECK (score BETWEEN 0 AND 100),
    PRIMARY KEY (hill_id, season, season_day)
);

-- Each day score as forecast lead_days ahead, beside the score from that day's archived weather.
CREATE TABLE forecast_scores (
    hill_id INT NOT NULL REFERENCES hills(id) ON DELETE CASCADE,
    day DATE NOT NULL,
    lead_days SMALLINT NOT NULL CHECK (lead_days BETWEEN 0 AND 6),
    forecast_score DOUBLE PRECISION NOT NULL,
    actual_score DOUBLE PRECISION,
    PRIMARY KEY (hill_id, day, lead_days)
);
