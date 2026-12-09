const path = require("path");
require("@next/env").loadEnvConfig(path.join(process.cwd(), "frontend"));

async function test() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  console.log("Supabase URL configured:", Boolean(url));
  console.log("Publishable key configured:", Boolean(key));

  try {
    const response = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: key }
    });

    console.log("Auth health HTTP status:", response.status);
    console.log("Auth health response:", await response.text());
  } catch (error) {
    console.log("Auth request failed:", error.message);
    console.log("Cause:", error.cause?.message || "No additional details");
  }
}

test();
