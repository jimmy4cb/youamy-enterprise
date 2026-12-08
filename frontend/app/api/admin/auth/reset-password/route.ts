import { NextResponse } from "next/server";
import { resetAdminPassword } from "@backend/lib/admin-auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { token?: string; password?: string } | null;
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!token || !password) {
    return NextResponse.json({ error: "Reset token and new password are required." }, { status: 400 });
  }

  try {
    const reset = await resetAdminPassword(token, password);
    if (!reset) {
      return NextResponse.json({ error: "This password reset link is invalid or has expired." }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: "Password reset. Sign in with your new password." });
  } catch (error) {
    if (error instanceof Error && error.message === "New password must be at least 12 characters.") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Admin password reset failed:", error);
    return NextResponse.json({ error: "Could not reset your password right now." }, { status: 500 });
  }
}
