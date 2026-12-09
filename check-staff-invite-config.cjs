const path = require("path");
require("@next/env").loadEnvConfig(path.join(process.cwd(), "frontend"));

console.log("Supabase URL:", Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL));
console.log("Supabase secret key:", Boolean(process.env.SUPABASE_SECRET_KEY));
console.log("Service role key:", Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY));
console.log("Site URL:", Boolean(process.env.NEXT_PUBLIC_SITE_URL));

if (process.env.NEXT_PUBLIC_SITE_URL) {
  try {
    console.log("Site URL origin:", new URL(process.env.NEXT_PUBLIC_SITE_URL).origin);
  } catch {
    console.log("Site URL format: INVALID");
  }
}
