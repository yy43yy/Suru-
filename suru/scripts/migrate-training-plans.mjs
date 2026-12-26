import env from "@next/env";
import { neon } from "@neondatabase/serverless";
import { readFile } from "node:fs/promises";

env.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing.");
const sql = neon(process.env.DATABASE_URL);
const version = "008_save_training_plans";
const migration = await readFile(new URL("../app/db/migrations/008_save_training_plans.sql", import.meta.url), "utf8");
// This migration contains ordinary DDL only, with no procedural SQL blocks.
const statements = migration.split(";").map((statement) => statement.trim()).filter(Boolean);
await sql`CREATE TABLE IF NOT EXISTS suru_schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
const applied = await sql`SELECT version FROM suru_schema_migrations WHERE version = ${version}`;
if (applied.length) {
  console.log("Training-plan migration is already applied.");
} else {
  await sql.transaction([
    ...statements.map((statement) => sql.query(statement)),
    sql`INSERT INTO suru_schema_migrations (version) VALUES (${version})`,
  ]);
  console.log("Applied training-plan migration atomically. Existing records were preserved.");
}
