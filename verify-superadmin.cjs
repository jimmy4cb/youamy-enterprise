const path = require("path");
require("@next/env").loadEnvConfig(path.join(process.cwd(), "frontend"));

const { createClient } = require("@supabase/supabase-js");

async function check() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const { data, error } = await supabase.auth.admin.getUserById(
    "b8fc9541-e71e-43e8-ad53-b2474ec78582"
  );

  if (error) throw error;

  console.log({
    email: data.user.email,
    emailVerified: Boolean(data.user.email_confirmed_at),
    createdAt: data.user.created_at
  });
}

check().catch(error => console.error(error.message));
