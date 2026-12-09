-- A Google subject has one owner, and an app account links one Google identity.
-- Scope these constraints to the new provider so legacy records are preserved.
CREATE UNIQUE INDEX IF NOT EXISTS account_google_subject_unique
  ON "account" ("accountId") WHERE "providerId" = 'google';
CREATE UNIQUE INDEX IF NOT EXISTS account_google_user_unique
  ON "account" ("userId") WHERE "providerId" = 'google';
