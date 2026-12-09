import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@backend/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  const next = request.nextUrl.searchParams.get("next");
  const destination = next === "/admin/reset-password"
    || next === "/client/reset-password"
    || next === "/sign-in?confirmed=1"
    ? next
    : "/admin";
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!siteUrl) throw new Error("Set NEXT_PUBLIC_SITE_URL to the canonical application URL.");

  const redirect = (path: string) => NextResponse.redirect(new URL(path, siteUrl));
  const errorDestination = destination === "/client/reset-password"
    ? "/client/reset-password?error=recovery"
    : destination === "/sign-in?confirmed=1"
    ? "/sign-in?error=confirmation"
    : "/admin/reset-password?error=recovery";

  const supabase = await createSupabaseServerClient();
  let callbackError: Error | null = null;
  if (code) {
    const result = await supabase.auth.exchangeCodeForSession(code);
    callbackError = result.error;
  } else {
    if (!tokenHash || (type !== "invite" && type !== "recovery" && type !== "signup")) {
      return redirect(errorDestination);
    }
    const result = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    callbackError = result.error;
  }
  if (callbackError) {
    console.error("Could not exchange Supabase Auth callback code:", callbackError);
    return redirect(errorDestination);
  }

  return redirect(destination);
}
