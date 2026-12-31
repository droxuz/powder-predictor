-- Base depth and open status from a hill's own report page, or entered by an admin (source_url is null).
CREATE TABLE base_reports (
    id BIGSERIAL PRIMARY KEY,
    hill_id INT NOT NULL REFERENCES hills(id) ON DELETE CASCADE,
    base_low_cm DOUBLE PRECISION CHECK (base_low_cm BETWEEN 0 AND 400),
    base_high_cm DOUBLE PRECISION CHECK (base_high_cm BETWEEN 0 AND 400),
    is_open BOOLEAN,
    source_url TEXT,
    observed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((base_low_cm IS NULL) = (base_high_cm IS NULL)),
    CHECK (base_low_cm <= base_high_cm),
    CHECK (base_low_cm IS NOT NULL OR is_open IS NOT NULL)
);

CREATE INDEX idx_base_reports_hill_time ON base_reports(hill_id, observed_at DESC);

-- When each report page was last requested, so no site is asked more than twice a day.
CREATE TABLE base_fetches (
    hill_id INT PRIMARY KEY REFERENCES hills(id) ON DELETE CASCADE,
    fetched_at TIMESTAMPTZ NOT NULL
);

-- The newest base from a report, the newest base from an admin, and the newest open status of either kind.
CREATE VIEW latest_bases AS
SELECT h.id AS hill_id,
       r.base_low_cm AS report_low, r.base_high_cm AS report_high, r.observed_at AS report_at,
       a.base_low_cm AS admin_low, a.base_high_cm AS admin_high, a.observed_at AS admin_at,
       o.is_open, o.observed_at AS is_open_at
FROM hills h
LEFT JOIN LATERAL (
    SELECT * FROM base_reports
    WHERE hill_id = h.id AND source_url IS NOT NULL AND base_low_cm IS NOT NULL
    ORDER BY observed_at DESC, id DESC LIMIT 1
) r ON true
LEFT JOIN LATERAL (
    SELECT * FROM base_reports
    WHERE hill_id = h.id AND source_url IS NULL AND base_low_cm IS NOT NULL
    ORDER BY observed_at DESC, id DESC LIMIT 1
) a ON true
LEFT JOIN LATERAL (
    SELECT is_open, observed_at FROM base_reports
    WHERE hill_id = h.id AND is_open IS NOT NULL
    ORDER BY observed_at DESC, id DESC LIMIT 1
) o ON true;
