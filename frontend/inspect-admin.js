
require("@next/env").loadEnvConfig(process.cwd());

const { Pool } = require("pg");

async function inspect() {
  const pool = new Pool({
    connectionString:
      process.env.DATABASE_URL || process.env.SUPABASE_DB_URL,
    ssl: { rejectUnauthorized: false },
  });

  try {
    const columns = await pool.query(`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'yel'
        AND table_name = 'admin_users'
      ORDER BY ordinal_position
    `);

    console.log("\nADMIN TABLE COLUMNS:");
    console.table(columns.rows);

    const staff = await pool.query(`
      SELECT id, name, email, role, active
      FROM yel.admin_users
    `);

    console.log("\nSTAFF ACCOUNTS:");
    console.table(staff.rows);
  } catch (error) {
    console.error("Database inspection failed:", error.message);
  } finally {
    await pool.end();
  }
}

inspect();
