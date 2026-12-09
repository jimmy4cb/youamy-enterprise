const path = require("path");
const fs = require("fs");
const dotenv = require("dotenv");

function inspect(file) {
  if (!fs.existsSync(file)) {
    console.log(`\n${file}: NOT FOUND`);
    return;
  }

  const env = dotenv.parse(fs.readFileSync(file));

  console.log(`\n${file}:`);

  for (const key of ["DATABASE_URL", "SUPABASE_DB_URL"]) {
    if (env[key]) {
      try {
        const u = new URL(env[key]);
        console.log(`${key}: host=${u.hostname}, port=${u.port || "default"}, database=${u.pathname}`);
      } catch {
        console.log(`${key}: configured, but URL format could not be parsed`);
      }
    } else {
      console.log(`${key}: MISSING`);
    }
  }

  if (env.NEXT_PUBLIC_SUPABASE_URL) {
    try {
      console.log("SUPABASE_URL host:", new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname);
    } catch {
      console.log("SUPABASE_URL: invalid format");
    }
  } else {
    console.log("SUPABASE_URL: MISSING");
  }
}

inspect(".env.local");
inspect(path.join("frontend", ".env.local"));
