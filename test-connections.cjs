const path = require("path");
require("@next/env").loadEnvConfig(path.join(process.cwd(), "frontend"));

const { Pool } = require("pg");

async function testConnections() {
  console.log("\n--- POSTGRESQL CONNECTION ---");

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });

  try {
    const result = await pool.query(`
      SELECT
        current_database() AS database,
        current_schema() AS schema,
        to_regclass('yel.admin_users') AS admin_table
    `);

    console.table(result.rows);

    const columns = await pool.query(`
      SELECT column_name, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'yel'
        AND table_name = 'admin_users'
        AND column_name IN ('auth_user_id', 'password_hash')
      ORDER BY column_name
    `);

    console.log("Admin authentication columns:");
    console.table(columns.rows);
    console.log("PostgreSQL: CONNECTED");
  } catch (error) {
    console.log("PostgreSQL: FAILED -", error.message);
  } finally {
    await pool.end();
  }

  console.log("\n--- SUPABASE AUTH CONNECTION ---");

  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const response = await fetch(`${url}/auth/v1/health`);

    console.log("HTTP status:", response.status);
    console.log("Supabase Auth:", response.ok ? "REACHABLE" : "RESPONDED WITH AN ERROR");
  } catch (error) {
    console.log("Supabase Auth: FAILED -", error.message);
  }
}

testConnections();
