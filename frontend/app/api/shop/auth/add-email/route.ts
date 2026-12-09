import { NextResponse } from "next/server";
import {
  CUSTOMER_SESSION_COOKIE,
  authenticateCustomer,
  getCurrentCustomer,
  linkCustomerEmail,
} from "@backend/lib/customer-auth";
import { queryOne, type RowDataPacket } from "@backend/lib/postgres";
import { createSupabaseAdminClient } from "@backend/lib/supabase/admin";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as {
    email?: string;
    currentPassword?: string;
  } | null;
  const email = body?.email?.trim().toLowerCase();
  if (!email || !body?.currentPassword) {
    return NextResponse.json({ error: "Email and current password are required." }, { status: 400 });
  }

  try {
    const customer = await getCurrentCustomer();
    if (!customer) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    if (customer.email) {
      return NextResponse.json({ error: "An email is already linked to this account." }, { status: 409 });
    }

    const verifiedCustomer = await authenticateCustomer(customer.phone || "", body.currentPassword);
    if (!verifiedCustomer || verifiedCustomer.id !== customer.id) {
      return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
    }

    const existing = await queryOne<RowDataPacket>(
      `SELECT id FROM customers WHERE LOWER(email) = LOWER(?) LIMIT 1`,
      [email],
    );
    if (existing) {
      return NextResponse.json({ error: "That email cannot be linked. Contact support if you need help." }, { status: 409 });
    }

    const callbackUrl = new URL("/auth/callback", new URL(request.url).origin);
    callbackUrl.searchParams.set("next", "/client/reset-password");
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase.auth.admin.inviteUserByEmail(email, {
      redirectTo: callbackUrl.toString(),
    });
    if (error || !data.user) {
      if (error && (error.status === undefined || error.status === 0 || error.status >= 500)) {
        console.error("Could not invite customer to Supabase Auth:", error.message);
        return NextResponse.json({ error: "Could not send an email setup link right now." }, { status: 503 });
      }
      return NextResponse.json({ error: "That email cannot be linked. Contact support if you need help." }, { status: 409 });
    }

    try {
      await linkCustomerEmail(customer.id, email, data.user.id);
    } catch (error) {
      const { error: deleteError } = await supabase.auth.admin.deleteUser(data.user.id);
      if (deleteError) {
        console.error("Could not remove the unlinked customer Auth account:", deleteError.message);
      }
      throw error;
    }

    const response = NextResponse.json({
      ok: true,
      message: "We sent an email setup link. Open it to set a new password for your account.",
    });
    response.cookies.delete(CUSTOMER_SESSION_COOKIE);
    return response;
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error
      ? error.code
      : undefined;
    const message = error instanceof Error ? error.message : "";
    if (code === "23505" || message.includes("already exists")) {
      return NextResponse.json({ error: "That email cannot be linked. Contact support if you need help." }, { status: 409 });
    }
    console.error("Could not add customer email:", error);
    return NextResponse.json({ error: "Could not update your account right now." }, { status: 500 });
  }
}
