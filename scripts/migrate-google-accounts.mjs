import { readFileSync } from "node:fs";
import pg from "pg";

const required = [
  "DATABASE_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "BETTER_AUTH_URL",
  "BETTER_AUTH_SECRET",
];

if (process.env.VERCEL_ENV !== "production" || required.some((key) => !process.env[key]?.trim())) {
  console.error("VELENKA production auth build settings are incomplete");
  process.exit(1);
}

const migration = readFileSync(new URL("../migrations/0010_direct_google.sql", import.meta.url), "utf8");
const db = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 10000,
});

try {
  await db.connect();
  await db.query("BEGIN");
  await db.query("SET LOCAL lock_timeout TO 5000");
  await db.query("SET LOCAL statement_timeout TO 30000");
  await db.query(migration);
  const { rows } = await db.query(
    "SELECT indexrelid::regclass::text AS name FROM pg_index WHERE indrelid = $1::regclass AND indisvalid AND indisunique",
    ["account"],
  );
  const indexNames = new Set(rows.map((row) => row.name));
  if (!indexNames.has("account_google_subject_unique") || !indexNames.has("account_google_user_unique")) {
    throw new Error("Google account indexes are missing");
  }
  await db.query("COMMIT");
  console.log("VELENKA Google account indexes verified");
} catch (error) {
  await db.query("ROLLBACK").catch(() => {});
  const code = /^[0-9A-Z]{5}$/.test(error.code ?? "") ? error.code : "MIGRATION_FAILED";
  console.error("VELENKA Google index migration failed", code);
  process.exitCode = 1;
} finally {
  await db.end().catch(() => {});
}
