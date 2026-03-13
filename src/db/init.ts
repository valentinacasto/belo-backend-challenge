import { readFileSync } from "node:fs";
import { join } from "node:path";
import bcrypt from "bcrypt";
import { query } from "./index.js";

// Resolve from project root so it works when running from dist/
const schemaPath = join(process.cwd(), "src", "db", "schema.sql");

export async function initSchema(): Promise<void> {
  const schema = readFileSync(schemaPath, "utf-8");
  await query(schema);
}

const DEFAULT_PASSWORD = "password123";

/** Seed default users with hashed password. Inserts or updates password_hash on conflict (backfills existing DBs). */
export async function seedUsers(): Promise<void> {
  const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 10);
  await query(
    `INSERT INTO users (account_number, name, email, password_hash, balance)
     VALUES ($1, $2, $3, $4, $5), ($6, $7, $8, $9, $10)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
    [
      "ACC001", "Julia", "julia@example.com", passwordHash, 1000000,
      "ACC002", "Juan", "juan@example.com", passwordHash, 500000,
    ]
  );
}
