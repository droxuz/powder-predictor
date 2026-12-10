-- SQL Schema for Powder Predictor

CREATE TABLE hills (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    location VARCHAR(255) NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    description TEXT,
    open_time TIME NOT NULL,
    close_time TIME NOT NULL
);

CREATE TABLE hill_conditions (
    id SERIAL PRIMARY KEY,
    hill_id INT NOT NULL,
    timestamp TIMESTAMP NOT NULL,
    temperature_2m DOUBLE PRECISION,
    wind_speed_10m DOUBLE PRECISION,
    wind_gusts_10m DOUBLE PRECISION,
    rain DOUBLE PRECISION,
    snowfall DOUBLE PRECISION,
    snow_depth DOUBLE PRECISION,
    FOREIGN KEY (hill_id) REFERENCES hills(id) ON DELETE CASCADE,
    UNIQUE (hill_id, timestamp)
);

CREATE INDEX idx_condition_time ON hill_conditions(timestamp);
CREATE INDEX idx_condition_hill ON hill_conditions(hill_id);

CREATE TABLE powder_prediction_score (
    id SERIAL PRIMARY KEY,
    hill_id INT NOT NULL,
    timestamp TIMESTAMP NOT NULL,
    powder_score DOUBLE PRECISION NOT NULL
        CHECK (powder_score >= 0 AND powder_score <= 100),
    FOREIGN KEY (hill_id) REFERENCES hills(id) ON DELETE CASCADE,
    UNIQUE (hill_id, timestamp)
);

CREATE INDEX idx_pow_scores_hill_time
ON powder_prediction_score(hill_id, timestamp);

-- Accounts and rider condition reports

-- Passwords are never stored: password_hash holds "scrypt$<salt hex>$<hash hex>".
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(24) NOT NULL UNIQUE
        CHECK (username ~ '^[a-z0-9_]{3,24}$'),
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- token_hash is the SHA-256 of the session cookie, so a leaked table can't be used to log in.
CREATE TABLE sessions (
    token_hash CHAR(64) PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE condition_reports (
    id SERIAL PRIMARY KEY,
    hill_id INT NOT NULL REFERENCES hills(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    condition VARCHAR(16) NOT NULL
        CHECK (condition IN ('powder', 'packed', 'groomed', 'icy', 'slushy')),
    user_score SMALLINT CHECK (user_score BETWEEN 1 AND 10),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_reports_hill_time ON condition_reports(hill_id, created_at DESC);
