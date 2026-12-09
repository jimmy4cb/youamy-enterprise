const path = require("path");
require("@next/env").loadEnvConfig(path.join(process.cwd(), "frontend"));

const required = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "DATABASE_URL"
];

console.log("Environment variable availability:");
for (const key of required) {
  console.log(`${key}: ${process.env[key] ? "FOUND" : "MISSING"}`);
}
