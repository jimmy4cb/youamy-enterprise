const path = require("path");
require("@next/env").loadEnvConfig(path.join(process.cwd(), "frontend"));

const { createClient } = require("@supabase/supabase-js");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY
)?.trim();

async function test() {
  if (!url || !key) {
    console.log("Admin client configuration is incomplete.");
    process.exitCode = 1;
    return;
  }

  const supabase = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { data, error } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1,
  });

  if (error) {
    console.log("Supabase Admin API test failed:", error.message);
    process.exitCode = 1;
    return;
  }

  console.log("Supabase Admin API: SUCCESS");
  console.log("Can list Auth users:", Array.isArray(data.users));
  console.log("No user details displayed.");
}

test();
