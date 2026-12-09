require("@next/env").loadEnvConfig(process.cwd());

const fs = require("fs");
const { Pool } = require("pg");

async function runMigration() {
  const connectionString =
    process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;

  if (!connectionString) {
    throw new Error("Database connection is not configured.");
  }

  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    const migration = fs.readFileSync(
      "supabase/migrations/20261208202227_staff_supabase_auth.sql",
      "utf8"
    );

    console.log("Applying staff authentication migration...");
    await pool.query(migration);

    const result = await pool.query(`
      SELECT column_name, is_nullable, data_type
      FROM information_schema.columns
      WHERE table_schema = 'yel'
        AND table_name = 'admin_users'
        AND column_name IN ('auth_user_id', 'password_hash')
      ORDER BY column_name
    `);

    console.log("\nUpdated admin_users columns:");
    console.table(result.rows);
    console.log("\nMigration completed successfully.");
  } catch (error) {
    console.error("Migration failed:", error.message);
  } finally {
    await pool.end();
  }
}

runMigration();
