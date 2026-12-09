const path = require("path");
require("@next/env").loadEnvConfig(path.join(process.cwd(), "frontend"));
const { Pool } = require("pg");

async function main() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });

  try {
    const { rows } = await pool.query(`
      SELECT id, name, email, role, active,
             CASE WHEN auth_user_id IS NOT NULL THEN 'LINKED'
                  ELSE 'NOT LINKED' END AS auth_status
      FROM yel.admin_users
      ORDER BY id
    `);

    console.table(rows);
    console.log(
      "All active staff linked:",
      rows.filter((r) => Number(r.active) === 1)
        .every((r) => r.auth_status === "LINKED")
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("Verification failed:", error.message);
  process.exitCode = 1;
});
