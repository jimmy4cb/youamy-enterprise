import { createClient } from "@supabase/supabase-js";
import pg from "pg";

async function linkCustomerAuth() {
  const connectionString = process.env.DATABASE_URL?.trim() || process.env.SUPABASE_DB_URL?.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!connectionString || !supabaseUrl || !serviceRoleKey || !siteUrl) {
    throw new Error(
      "Set DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and NEXT_PUBLIC_SITE_URL.",
    );
  }
  if (!/^postgres(?:ql)?:\/\//i.test(connectionString)) {
    throw new Error("DATABASE_URL or SUPABASE_DB_URL must be a PostgreSQL connection string.");
  }

  const inviteUrl = new URL("/auth/callback", siteUrl);
  inviteUrl.searchParams.set("next", "/client/reset-password");
  const pool = new pg.Pool({ connectionString, max: 1, connectionTimeoutMillis: 10_000 });
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });

  try {
    const authEmails = new Set();
    for (let page = 1; ; page += 1) {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      data.users.forEach((user) => {
        if (user.email) authEmails.add(user.email.toLowerCase());
      });
      if (data.users.length < 1000) break;
    }

    const { rows } = await pool.query(
      `SELECT id, email
       FROM yel.customers
       WHERE email IS NOT NULL AND auth_user_id IS NULL
       ORDER BY id`,
    );
    const duplicateEmails = new Set();
    const seenEmails = new Set();
    for (const customer of rows) {
      const email = String(customer.email).trim().toLowerCase();
      if (seenEmails.has(email)) duplicateEmails.add(email);
      seenEmails.add(email);
    }

    const failures = [];
    for (const customer of rows) {
      const email = String(customer.email).trim().toLowerCase();
      if (duplicateEmails.has(email)) {
        failures.push(`${email}: multiple customer rows share this email; review and resolve manually.`);
        continue;
      }
      if (authEmails.has(email)) {
        failures.push(`${email}: an Auth account already exists; verify ownership and link it manually.`);
        continue;
      }

      const { data: invited, error: inviteError } = await supabase.auth.admin.inviteUserByEmail(email, {
        redirectTo: inviteUrl.toString(),
      });
      if (inviteError || !invited.user) {
        failures.push(`${email}: ${inviteError?.message || "Supabase Auth returned no user."}`);
        continue;
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await client.query(
          `UPDATE yel.customers
           SET auth_user_id = $1, password_hash = NULL
           WHERE id = $2 AND auth_user_id IS NULL`,
          [invited.user.id, customer.id],
        );
        if (result.rowCount !== 1) {
          throw new Error("Customer row changed while it was being linked.");
        }
        await client.query(`DELETE FROM yel.customer_sessions WHERE customer_id = $1`, [customer.id]);
        await client.query("COMMIT");
        authEmails.add(email);
        console.log(`Linked customer account ${email}.`);
      } catch (error) {
        await client.query("ROLLBACK");
        const { error: deleteError } = await supabase.auth.admin.deleteUser(invited.user.id);
        if (deleteError) {
          console.error(`Could not remove the unlinked Auth account for ${email}:`, deleteError.message);
        }
        failures.push(`${email}: ${error instanceof Error ? error.message : String(error)}`);
      } finally {
        client.release();
      }
    }

    if (failures.length) {
      console.error("Some customer accounts need manual review:");
      failures.forEach((failure) => console.error(`- ${failure}`));
      process.exitCode = 1;
    } else {
      console.log(`Linked ${rows.length} customer account(s).`);
    }
  } finally {
    await pool.end();
  }
}

linkCustomerAuth().catch((error) => {
  console.error("Customer Auth linking failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
