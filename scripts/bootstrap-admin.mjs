import { createClient } from "@supabase/supabase-js";
import pg from "pg";

async function bootstrapAdmin() {
  const connectionString = process.env.DATABASE_URL?.trim() || process.env.SUPABASE_DB_URL?.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const name = process.env.ADMIN_BOOTSTRAP_NAME?.trim() || "Super Admin";
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;

  if (!connectionString || !supabaseUrl || !serviceRoleKey || !email || !password) {
    throw new Error(
      "Set DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_BOOTSTRAP_EMAIL, and ADMIN_BOOTSTRAP_PASSWORD.",
    );
  }
  if (!/^postgres(?:ql)?:\/\//i.test(connectionString)) {
    throw new Error("DATABASE_URL or SUPABASE_DB_URL must be a PostgreSQL connection string.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("ADMIN_BOOTSTRAP_EMAIL must be a valid email address.");
  }
  if (password.length < 12) {
    throw new Error("ADMIN_BOOTSTRAP_PASSWORD must be at least 12 characters.");
  }

  const pool = new pg.Pool({ connectionString, max: 1, connectionTimeoutMillis: 10_000 });
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });
  try {
    const existing = await pool.query(
      "SELECT id, auth_user_id FROM yel.admin_users WHERE email = $1 LIMIT 1",
      [email],
    );
    if (existing.rows.length) {
      throw new Error("A staff row already uses this email; do not overwrite it with bootstrap credentials.");
    }

    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) throw error;
    if (!data.user) throw new Error("Supabase Auth did not return the bootstrapped user.");

    try {
      const result = await pool.query(
        `INSERT INTO yel.admin_users (name, email, auth_user_id, password_hash, role, active)
         VALUES ($1, $2, $3, NULL, 'super_admin', 1)
         RETURNING id`,
        [name, email, data.user.id],
      );
      if (!result.rows[0]) throw new Error("Supabase did not return the bootstrapped admin account.");
      console.log(`Super-admin account ready for ${email}.`);
    } catch (error) {
      const { error: deleteError } = await supabase.auth.admin.deleteUser(data.user.id);
      if (deleteError) console.error("Could not remove the Auth user after bootstrap failed:", deleteError.message);
      throw error;
    }
  } finally {
    await pool.end();
  }
}

bootstrapAdmin().catch((error) => {
  console.error("Admin bootstrap failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
