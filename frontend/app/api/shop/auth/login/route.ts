import { NextResponse } from "next/server";
import {
  CUSTOMER_SESSION_COOKIE,
  authenticateCustomer,
  createCustomerSession,
  getCustomerAuthByPhone,
  getCustomerByAuthUserId,
} from "@backend/lib/customer-auth";
import { createSupabaseServerClient } from "@backend/lib/supabase/server";

function authFailure(error: { status?: number; message: string } | null) {
  if (error && (error.status === undefined || error.status === 0 || error.status >= 500)) {
    console.error("Customer Supabase sign-in failed:", error.message);
    return NextResponse.json({ error: "Could not sign in right now." }, { status: 503 });
  }
  return NextResponse.json({ error: "Incorrect email/phone or password." }, { status: 401 });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as {
    identifier?: string;
    password?: string;
  } | null;

  if (!body?.identifier?.trim() || !body.password) {
    return NextResponse.json({ error: "Email or phone and password are required." }, { status: 400 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const identifier = body.identifier.trim();
    const isEmail = identifier.includes("@");

    if (isEmail) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: identifier.toLowerCase(),
        password: body.password,
      });
      if (error) return authFailure(error);
      if (!data.user) return authFailure(null);

      const customer = await getCustomerByAuthUserId(data.user.id);
      if (!customer) {
        const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
        if (signOutError) throw signOutError;
        return NextResponse.json({ error: "Incorrect email/phone or password." }, { status: 401 });
      }

      const response = NextResponse.json({ ok: true, customer });
      response.cookies.delete(CUSTOMER_SESSION_COOKIE);
      return response;
    }

    const mappedAccount = await getCustomerAuthByPhone(identifier);
    if (mappedAccount) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: mappedAccount.email,
        password: body.password,
      });
      if (error) return authFailure(error);
      if (!data.user || data.user.id !== mappedAccount.authUserId) {
        if (data.user) {
          const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
          if (signOutError) throw signOutError;
        }
        return NextResponse.json({ error: "Incorrect email/phone or password." }, { status: 401 });
      }
      const customer = await getCustomerByAuthUserId(data.user.id);
      if (!customer) {
        const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
        if (signOutError) throw signOutError;
        return NextResponse.json({ error: "Incorrect email/phone or password." }, { status: 401 });
      }
      const response = NextResponse.json({ ok: true, customer });
      response.cookies.delete(CUSTOMER_SESSION_COOKIE);
      return response;
    }

    const customer = await authenticateCustomer(body.identifier, body.password);
    if (!customer) {
      return NextResponse.json({ error: "Incorrect email/phone or password." }, { status: 401 });
    }
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) throw signOutError;
    const sessionId = await createCustomerSession(customer.id);
    const isHttps = request.headers.get("x-forwarded-proto") === "https" || request.url.startsWith("https://");
    const response = NextResponse.json({ ok: true, customer });
    response.cookies.set(CUSTOMER_SESSION_COOKIE, sessionId, {
      httpOnly: true,
      secure: isHttps,
      sameSite: "lax",
      maxAge: 14 * 24 * 60 * 60,
      path: "/",
    });
    return response;
  } catch (error) {
    console.error("Customer sign-in failed:", error);
    return NextResponse.json({ error: "Could not sign in right now." }, { status: 500 });
  }
}
