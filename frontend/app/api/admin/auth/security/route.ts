import { NextResponse } from "next/server";
import { executeSql } from "@backend/lib/postgres";
import { getSessionUser, logAdminActivity } from "@backend/lib/admin-auth";
import { createSupabaseServerClient } from "@backend/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const supabase = await createSupabaseServerClient();
  const { data: factors, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;

  return NextResponse.json({
    totpEnabled: factors.totp.some((factor) => factor.status === "verified"),
  });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const body = await request.json().catch(() => null) as {
    action?: "setup" | "enable" | "disable" | "change_password";
    factorId?: string;
    code?: string;
    newPassword?: string;
    confirmPassword?: string;
  } | null;
  if (!body?.action) return NextResponse.json({ error: "Invalid action." }, { status: 400 });

  const supabase = await createSupabaseServerClient();

  if (body.action === "setup") {
    const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
    if (listError) throw listError;
    for (const factor of factors.totp.filter((candidate) => candidate.status !== "verified")) {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
      if (error) throw error;
    }

    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `Youamy staff (${user.email})`,
    });
    if (error) throw error;
    return NextResponse.json({
      factorId: data.id,
      secret: data.totp.secret,
      qrCode: data.totp.qr_code,
    });
  }

  if (body.action === "enable") {
    if (!body.factorId || !body.code || !/^\d{6}$/.test(body.code.trim())) {
      return NextResponse.json({ error: "Enter the six-digit authenticator code." }, { status: 400 });
    }
    const challenge = await supabase.auth.mfa.challenge({ factorId: body.factorId });
    if (challenge.error) throw challenge.error;
    const verification = await supabase.auth.mfa.verify({
      factorId: body.factorId,
      challengeId: challenge.data.id,
      code: body.code.trim(),
    });
    if (verification.error) {
      return NextResponse.json({ error: "Invalid authenticator code." }, { status: 400 });
    }

    await executeSql(`UPDATE admin_users SET totp_secret = NULL, totp_enabled = 1 WHERE id = ?`, [user.id]);
    await logAdminActivity({
      userId: user.id,
      actorName: user.name,
      action: "admin.2fa_enabled",
      entityType: "admin_user",
      entityId: user.id,
      details: `${user.name} enabled TOTP 2FA`,
    });
    return NextResponse.json({ ok: true, totpEnabled: true });
  }

  if (body.action === "disable") {
    const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
    if (listError) throw listError;
    for (const factor of factors.totp) {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
      if (error) throw error;
    }
    await executeSql(`UPDATE admin_users SET totp_enabled = 0, totp_secret = NULL WHERE id = ?`, [user.id]);
    await logAdminActivity({
      userId: user.id,
      actorName: user.name,
      action: "admin.2fa_disabled",
      entityType: "admin_user",
      entityId: user.id,
      details: `${user.name} disabled TOTP 2FA`,
    });
    return NextResponse.json({ ok: true, totpEnabled: false });
  }

  if (body.action === "change_password") {
    if (!body.newPassword || !body.confirmPassword) {
      return NextResponse.json({ error: "Complete all password fields." }, { status: 400 });
    }
    if (body.newPassword.length < 12) {
      return NextResponse.json({ error: "New password must be at least 12 characters." }, { status: 400 });
    }
    if (body.newPassword !== body.confirmPassword) {
      return NextResponse.json({ error: "New passwords do not match." }, { status: 400 });
    }
    const { error } = await supabase.auth.updateUser({ password: body.newPassword });
    if (error) throw error;
    await logAdminActivity({
      userId: user.id,
      actorName: user.name,
      action: "admin.password_changed",
      entityType: "admin_user",
      entityId: user.id,
      details: `${user.name} updated their password`,
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
