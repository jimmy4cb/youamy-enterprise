import { NextResponse } from "next/server";
import { createAdminPasswordReset, revokeAdminPasswordReset } from "@backend/lib/admin-auth";

export const dynamic = "force-dynamic";

const htmlEntities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "\"": "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => htmlEntities[character] || character);
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { email?: string } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid work email address." }, { status: 400 });
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const sender = process.env.ADMIN_RESET_EMAIL_FROM?.trim();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!apiKey || !sender || !siteUrl) {
    console.error("Admin password reset email is not configured. Set RESEND_API_KEY, ADMIN_RESET_EMAIL_FROM, and NEXT_PUBLIC_SITE_URL.");
    return NextResponse.json({ error: "Password reset email is temporarily unavailable." }, { status: 503 });
  }

  try {
    let resetOrigin: URL;
    try {
      resetOrigin = new URL(siteUrl);
    } catch (error) {
      console.error("NEXT_PUBLIC_SITE_URL is invalid for admin password reset links:", error);
      return NextResponse.json({ error: "Password reset email is temporarily unavailable." }, { status: 503 });
    }
    if (!["http:", "https:"].includes(resetOrigin.protocol)) {
      console.error("NEXT_PUBLIC_SITE_URL must use HTTP or HTTPS for admin password reset links.");
      return NextResponse.json({ error: "Password reset email is temporarily unavailable." }, { status: 503 });
    }

    const reset = await createAdminPasswordReset(email);
    if (reset) {
      const resetUrl = new URL("/admin/reset-password", resetOrigin);
      resetUrl.searchParams.set("token", reset.token);
      try {
        const delivery = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: sender,
            to: [reset.email],
            subject: "Reset your Youamy staff password",
            html: `<p>Hello ${escapeHtml(reset.name)},</p>
              <p>Use this link to reset your staff workspace password. It expires in one hour.</p>
              <p><a href="${resetUrl.toString()}">Reset your password</a></p>
              <p>If you did not request this, you can ignore this email.</p>`,
          }),
        });
        if (!delivery.ok) {
          throw new Error(`Resend returned ${delivery.status}: ${await delivery.text()}`);
        }
      } catch (error) {
        await revokeAdminPasswordReset(reset.token);
        console.error("Admin password reset email delivery failed:", error);
      }
    }
  } catch (error) {
    console.error("Admin password reset request failed:", error);
    return NextResponse.json({ error: "Could not request a password reset right now." }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    message: "If an active staff account exists for that email, reset instructions have been sent.",
  });
}
