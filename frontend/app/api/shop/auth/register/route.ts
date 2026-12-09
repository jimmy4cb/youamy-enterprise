import { NextResponse } from "next/server";
import {
  CUSTOMER_SESSION_COOKIE,
  createCustomerSession,
  registerCustomer,
} from "@backend/lib/customer-auth";
import { createSupabaseAdminClient } from "@backend/lib/supabase/admin";
import { createSupabaseServerClient } from "@backend/lib/supabase/server";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as {
    fullName?: string;
    email?: string;
    phone?: string;
    password?: string;
    city?: string;
  } | null;

  if (!body?.fullName?.trim() || !body.password) {
    return NextResponse.json({ error: "Full name and password are required." }, { status: 400 });
  }

  try {
    if (body.email?.trim()) {
      const supabase = await createSupabaseServerClient();
      const callbackUrl = new URL("/auth/callback", new URL(request.url).origin);
      callbackUrl.searchParams.set("next", "/sign-in?confirmed=1");
      const { data, error } = await supabase.auth.signUp({
        email: body.email.trim().toLowerCase(),
        password: body.password,
        options: {
          emailRedirectTo: callbackUrl.toString(),
        },
      });

      if (error) {
        if (error.status === undefined || error.status === 0 || error.status >= 500) {
          console.error("Customer Supabase sign-up failed:", error.message);
          return NextResponse.json({ error: "Could not create an account right now." }, { status: 503 });
        }
        return NextResponse.json({ error: "Could not create an account with those details." }, { status: 400 });
      }
      if (!data.user || data.user.identities?.length === 0) {
        return NextResponse.json({ error: "Could not create an account with those details." }, { status: 409 });
      }

      try {
        const customer = await registerCustomer({
          fullName: body.fullName,
          email: body.email,
          phone: body.phone,
          password: body.password,
          city: body.city,
          authUserId: data.user.id,
        });
        return NextResponse.json({
          ok: true,
          customer,
          confirmationRequired: !data.session,
        }, { status: 201 });
      } catch (error) {
        const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
        if (signOutError) {
          console.error("Could not clear the unlinked customer Auth session:", signOutError.message);
        }
        try {
          const { error: deleteError } = await createSupabaseAdminClient().auth.admin.deleteUser(data.user.id);
          if (deleteError) {
            console.error("Could not remove the unlinked customer Auth account:", deleteError.message);
          }
        } catch (cleanupError) {
          console.error("Could not remove the unlinked customer Auth account:", cleanupError);
        }
        throw error;
      }
    }

    const customer = await registerCustomer({
      fullName: body.fullName,
      phone: body.phone,
      password: body.password,
      city: body.city,
    });
    const sessionId = await createCustomerSession(customer.id);
    const isHttps = request.headers.get("x-forwarded-proto") === "https" || request.url.startsWith("https://");
    const response = NextResponse.json({ ok: true, customer }, { status: 201 });
    response.cookies.set(CUSTOMER_SESSION_COOKIE, sessionId, {
      httpOnly: true,
      secure: isHttps,
      sameSite: "lax",
      maxAge: 14 * 24 * 60 * 60,
      path: "/",
    });
    return response;
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Could not register account.";
    const code = typeof error === "object" && error !== null && "code" in error
      ? error.code
      : undefined;

    if (msg.includes("already exists") || code === "23505") {
      return NextResponse.json({ error: "An account already exists with these details." }, { status: 409 });
    }

    if (msg === "Provide at least an email address or phone number." || msg === "Password must be at least 8 characters.") {
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    console.error("Customer registration failed:", error);
    return NextResponse.json({ error: "Could not create an account right now." }, { status: 500 });
  }
}
