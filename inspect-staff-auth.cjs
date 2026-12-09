require("@next/env").loadEnvConfig(require("path").join(process.cwd(), "frontend"));

const { createClient } = require("@supabase/supabase-js");
const { Pool } = require("pg");

async function inspectStaffAuth() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY),
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL || process.env.SUPABASE_DB_URL,
    ssl: { rejectUnauthorized: false },
  });

  try {
    const staffResult = await pool.query(`
      SELECT id, name, email, role, active
      FROM yel.admin_users
      ORDER BY id
    `);

    let authUsers = [];
    let page = 1;

    while (true) {
      const { data, error } = await supabase.auth.admin.listUsers({
        page,
        perPage: 1000,
      });

      if (error) throw error;

      authUsers.push(...data.users);

      if (data.users.length < 1000) break;
      page++;
    }

    const authByEmail = new Map(
      authUsers
        .filter(user => user.email)
        .map(user => [user.email.toLowerCase(), user])
    );

    console.log("\nSTAFF ACCOUNT AUTH MATCHES:");

    console.table(
      staffResult.rows.map(staff => {
        const authUser = authByEmail.get(staff.email.toLowerCase());

        return {
          staff_id: staff.id,
          name: staff.name,
          email: staff.email,
          active: staff.active,
          supabase_auth_match: authUser ? "YES" : "NO",
          auth_user_id: authUser?.id || "NOT FOUND",
        };
      })
    );

    console.log("\nInspection completed. No records were changed.");
  } catch (error) {
    console.error("Inspection failed:", error.message);
  } finally {
    await pool.end();
  }
}

inspectStaffAuth();

