const path = require("path");
require("@next/env").loadEnvConfig(path.join(process.cwd(), "frontend"));

const { createClient } = require("@supabase/supabase-js");
const { Pool } = require("pg");

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const secretKey = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY
)?.trim();
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
const databaseUrl = (
  process.env.DATABASE_URL ||
  process.env.SUPABASE_DB_URL
)?.trim();

const staffEmails = [
  "georvaelsagit@gmail.com",
  "eochieng211@gmail.com",
  "aminaabdulyusuf@gmail.com",
  "yusf96@gmail.com",
];

async function findAuthUserByEmail(supabase, email) {
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: 1000,
    });

    if (error) throw error;

    const match = data.users.find(
      (user) => user.email?.toLowerCase() === email.toLowerCase()
    );

    if (match) return match;
    if (data.users.length < 1000) return null;
  }
}

async function main() {
  if (!supabaseUrl || !secretKey || !siteUrl || !databaseUrl) {
    throw new Error("Required Supabase or database configuration is missing.");
  }

  const supabase = createClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
    max: 2,
    connectionTimeoutMillis: 15000,
  });

  const redirectTo = new URL(
    "/auth/callback?next=/admin/reset-password",
    siteUrl
  ).toString();

  try {
    console.log("Checking existing staff records and Auth accounts...\n");

    for (const email of staffEmails) {
      const result = await pool.query(
        `SELECT id, name, email, role, active, auth_user_id
         FROM yel.admin_users
         WHERE LOWER(email) = LOWER($1)
         LIMIT 1`,
        [email]
      );

      const staff = result.rows[0];

      if (!staff) {
        console.log(`SKIPPED ${email}: no matching staff record.`);
        continue;
      }

      if (Number(staff.active) !== 1) {
        console.log(`SKIPPED ${email}: staff account is inactive.`);
        continue;
      }

      if (staff.auth_user_id) {
        console.log(`SKIPPED ${email}: already linked to Supabase Auth.`);
        continue;
      }

      const existingAuthUser = await findAuthUserByEmail(supabase, email);

      if (existingAuthUser) {
        console.log(
          `SKIPPED ${email}: an Auth account already exists. Manual identity verification is required.`
        );
        continue;
      }

      console.log(`Inviting ${staff.name} (${email})...`);

      const { data: invited, error: inviteError } =
        await supabase.auth.admin.inviteUserByEmail(email, {
          redirectTo,
        });

      if (inviteError) {
        console.log(`FAILED ${email}: ${inviteError.message}`);
        continue;
      }

      if (!invited.user?.id) {
        console.log(`FAILED ${email}: Supabase returned no user ID.`);
        continue;
      }

      try {
        const linked = await pool.query(
          `UPDATE yel.admin_users
           SET auth_user_id = $1, updated_at = NOW()
           WHERE id = $2
             AND LOWER(email) = LOWER($3)
             AND active = 1
             AND auth_user_id IS NULL
           RETURNING id, name, email, role, auth_user_id`,
          [invited.user.id, staff.id, email]
        );

        if (linked.rowCount !== 1) {
          throw new Error("Staff record changed or could not be linked.");
        }

        console.log(
          `SUCCESS: ${staff.name} invited and linked. Role preserved: ${staff.role}.`
        );
      } catch (linkError) {
        const { error: deleteError } =
          await supabase.auth.admin.deleteUser(invited.user.id);

        if (deleteError) {
          console.error(
            `WARNING: Could not remove unlinked Auth user for ${email}:`,
            deleteError.message
          );
        }

        console.log(
          `FAILED to link ${email}: ${linkError.message}`
        );
      }
    }

    console.log("\nInvitation process finished.");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("STAFF INVITATION SCRIPT FAILED:", error.message);
  process.exitCode = 1;
});
