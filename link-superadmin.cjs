const path = require("path");
require("@next/env").loadEnvConfig(path.join(process.cwd(), "frontend"));

const { Pool } = require("pg");

async function linkSuperAdmin() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL || process.env.SUPABASE_DB_URL,
    ssl: { rejectUnauthorized: false },
  });

  const staffId = 1;
  const email = "owinocliff328@gmail.com";
  const authUserId = "b8fc9541-e71e-43e8-ad53-b2474ec78582";

  try {
    await pool.query("BEGIN");

    const result = await pool.query(
      `UPDATE yel.admin_users
       SET auth_user_id = $1, updated_at = NOW()
       WHERE id = $2
         AND LOWER(email) = LOWER($3)
         AND active = 1
         AND auth_user_id IS NULL
       RETURNING id, name, email, role, auth_user_id`,
      [authUserId, staffId, email]
    );

    if (result.rowCount === 1) {
      await pool.query("COMMIT");
      console.log("Super Admin identity linked successfully:");
      console.table(result.rows);
    } else {
      await pool.query("ROLLBACK");
      console.log("No changes made. The record may already be linked or needs inspection.");
    }
  } catch (error) {
    await pool.query("ROLLBACK");
    console.error("Linking failed:", error.message);
  } finally {
    await pool.end();
  }
}

linkSuperAdmin();
