-- Better Auth tables, as its own generator writes them. "rateLimit" is used by phase 6.
CREATE TABLE "user" (
    "id" TEXT PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL UNIQUE,
    "emailVerified" BOOLEAN NOT NULL,
    "image" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "session" (
    "id" TEXT PRIMARY KEY,
    "expiresAt" TIMESTAMPTZ NOT NULL,
    "token" TEXT NOT NULL UNIQUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);

CREATE INDEX "session_userId_idx" ON "session"("userId");

CREATE TABLE "account" (
    "id" TEXT PRIMARY KEY,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMPTZ,
    "refreshTokenExpiresAt" TIMESTAMPTZ,
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL
);

CREATE INDEX "account_userId_idx" ON "account"("userId");

CREATE TABLE "verification" (
    "id" TEXT PRIMARY KEY,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");

CREATE TABLE "rateLimit" (
    "id" TEXT PRIMARY KEY,
    "key" TEXT NOT NULL UNIQUE,
    "count" INTEGER NOT NULL,
    "lastRequest" BIGINT NOT NULL
);

-- Old reports keep the username they were posted under. The old users and sessions tables have no
-- email addresses, so those accounts cannot move over. Nothing reads them now, and nothing is deleted here.
ALTER TABLE condition_reports
    ADD COLUMN member_id TEXT REFERENCES "user"("id") ON DELETE CASCADE,
    ADD COLUMN author TEXT,
    ALTER COLUMN user_id DROP NOT NULL;

UPDATE condition_reports r SET author = u.username FROM users u WHERE u.id = r.user_id;

ALTER TABLE condition_reports ADD CHECK (member_id IS NOT NULL OR author IS NOT NULL);

CREATE TABLE saved_hills (
    member_id TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
    hill_id INT NOT NULL REFERENCES hills(id) ON DELETE CASCADE,
    alert_threshold SMALLINT CHECK (alert_threshold BETWEEN 1 AND 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (member_id, hill_id)
);

-- One member's rating of one day at one hill, beside the day score the site gave it. For tuning the model later.
CREATE TABLE day_ratings (
    member_id TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
    hill_id INT NOT NULL REFERENCES hills(id) ON DELETE CASCADE,
    day DATE NOT NULL,
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    day_score DOUBLE PRECISION,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (member_id, hill_id, day)
);
