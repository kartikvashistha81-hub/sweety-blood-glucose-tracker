-- Sweety - Blood Glucose Tracker : PostgreSQL schema
-- Safe to run more than once (uses IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS users (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(100) NOT NULL,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT         NOT NULL,
    created_at    TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS glucose_readings (
    id           SERIAL PRIMARY KEY,
    user_id      INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reading_date DATE        NOT NULL,
    time_slot    VARCHAR(30) NOT NULL,
    value        INTEGER     NOT NULL,
    created_at   TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at   TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

    -- mg/dL must be a whole number (INTEGER) in the allowed range
    CONSTRAINT glucose_value_range CHECK (value BETWEEN 40 AND 600),
    CONSTRAINT glucose_time_slot_allowed CHECK (
        time_slot IN ('morning', 'after_breakfast', 'after_lunch', 'after_dinner')
    ),
    -- One reading per user, per day, per slot. This also stops two simultaneous
    -- requests from creating duplicates.
    CONSTRAINT glucose_unique_slot_per_day UNIQUE (user_id, reading_date, time_slot)
);

-- Speeds up "readings of this user in a date range" (lists and reports).
CREATE INDEX IF NOT EXISTS idx_glucose_user_date
    ON glucose_readings (user_id, reading_date DESC);
