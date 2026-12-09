const path = require("path");
require("@next/env").loadEnvConfig(path.join(process.cwd(), "frontend"));

const { Pool } = require("pg");

async function test() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 20000,
    query_timeout: 15000,
    max: 1,
  });

  try {
    const result = await pool.query(`
      SELECT
        current_database() AS database,
        current_user AS username,
        current_schema() AS schema,
        NOW() AS connected_at
    `);

    console.log("DATABASE CONNECTION SUCCESSFUL");
    console.table(result.rows);
  } catch (error) {
    console.log("DATABASE CONNECTION FAILED");
    console.log("Error code:", error.code || "not provided");
    console.log("Error message:", error.message);
  } finally {
    await pool.end();
  }
}

test();
