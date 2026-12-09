import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { executeSql } from "@backend/lib/postgres";
import { CUSTOMER_SESSION_COOKIE } from "@backend/lib/customer-auth";
import { createSupabaseServerClient } from "@backend/lib/supabase/server";

export async function POST() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(CUSTOMER_SESSION_COOKIE)?.value;
  if (sessionId) {
    await executeSql(`DELETE FROM customer_sessions WHERE id = ?`, [sessionId]);
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) {
    console.error("Customer sign-out failed:", error);
    const response = NextResponse.json({ error: "Could not sign out right now." }, { status: 500 });
    response.cookies.delete(CUSTOMER_SESSION_COOKIE);
    return response;
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(CUSTOMER_SESSION_COOKIE);
  return response;
}
