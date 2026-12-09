const path = require("path");
require("@next/env").loadEnvConfig(path.join(process.cwd(), "frontend"));

async function test() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  try {
    const response = await fetch(`${url}/auth/v1/user`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`
      },
      signal: AbortSignal.timeout(15000)
    });

    console.log("Auth user endpoint status:", response.status);
    console.log("Response:", await response.text());
  } catch (error) {
    console.log("Request failed:", error.message);
    console.log("Cause:", error.cause?.message || "No additional details");
  }
}

test();
