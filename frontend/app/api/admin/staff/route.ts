import { NextResponse } from "next/server";
import type { RowDataPacket } from "@backend/lib/postgres";
import { getSessionUser, logAdminActivity, type AdminRole } from "@backend/lib/admin-auth";
import { executeSql, queryOne, queryRows } from "@backend/lib/postgres";
import { createSupabaseAdminClient } from "@backend/lib/supabase/admin";

export const dynamic = "force-dynamic";

const allowedRoles: AdminRole[] = [
  "super_admin",
  "listings_admin",
  "orders_admin",
  "support_agent",
  "content_editor",
];

interface StaffAuthRow extends RowDataPacket {
  id: number;
  auth_user_id: string | null;
}

async function authUserExistsForEmail(email: string): Promise<boolean> {
  const supabaseAdmin = createSupabaseAdminClient();
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    if (data.users.some((candidate) => candidate.email?.toLowerCase() === email)) return true;
    if (data.users.length < 1000) return false;
  }
}

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const staff = await queryRows<RowDataPacket>(
    `SELECT id, name, email, role, totp_enabled, active, last_login_at, created_at
     FROM admin_users
     ORDER BY created_at DESC`,
  );

  return NextResponse.json({
    staff: staff.map((s) => ({
      ...s,
      id: Number(s.id),
      totp_enabled: Boolean(s.totp_enabled),
      active: Boolean(s.active),
    })),
  });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const body = await request.json().catch(() => null) as {
    name?: string;
    email?: string;
    role?: AdminRole;
  } | null;

  if (!body?.name?.trim() || !body.email?.trim() || !body.role) {
    return NextResponse.json({ error: "Name, email and role are required." }, { status: 400 });
  }
  if (!allowedRoles.includes(body.role)) {
    return NextResponse.json({ error: "Invalid role." }, { status: 400 });
  }

  const email = body.email.trim().toLowerCase();
  const existing = await queryOne<RowDataPacket>(`SELECT id FROM admin_users WHERE email = ? LIMIT 1`, [email]);
  if (existing) {
    return NextResponse.json({ error: "A staff account already uses that email." }, { status: 409 });
  }

  if (await authUserExistsForEmail(email)) {
    return NextResponse.json({
      error: "That email already has a Supabase Auth account; verify its ownership and link it manually before inviting.",
    }, { status: 409 });
  }

  const supabaseAdmin = createSupabaseAdminClient();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!siteUrl) throw new Error("Set NEXT_PUBLIC_SITE_URL to the canonical application URL.");
  const redirectTo = new URL("/auth/callback?next=/admin/reset-password", siteUrl).toString();
  const { data: invited, error: inviteError } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
    redirectTo,
  });
  if (inviteError) {
    if (inviteError.code === "email_exists") {
      return NextResponse.json({
        error: "That email already has a Supabase Auth account; link it to a staff record before inviting again.",
      }, { status: 409 });
    }
    throw inviteError;
  }
  if (!invited.user) throw new Error("Supabase Auth did not return the invited user.");

  let staffId: number;
  try {
    const result = await executeSql(
      `INSERT INTO admin_users (name, email, auth_user_id, password_hash, role, totp_enabled, active)
       VALUES (?, ?, ?, NULL, ?, 0, 1)`,
      [body.name.trim(), email, invited.user.id, body.role],
    );
    staffId = result.insertId;
  } catch (error) {
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(invited.user.id);
    if (deleteError) {
      console.error("Could not remove Supabase Auth user after staff creation failed:", deleteError);
    }
    throw error;
  }

  await logAdminActivity({
    userId: user.id,
    actorName: user.name,
    action: "staff.created",
    entityType: "admin_user",
    entityId: staffId,
    details: `Created ${body.role} account for ${email}`,
  });

  return NextResponse.json({ ok: true, id: staffId }, { status: 201 });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const body = await request.json().catch(() => null) as {
    id?: number;
    role?: AdminRole;
    active?: boolean;
    resetTotp?: boolean;
  } | null;

  if (!body?.id || !Number.isSafeInteger(body.id)) {
    return NextResponse.json({ error: "Staff ID is required." }, { status: 400 });
  }
  if (body.role && !allowedRoles.includes(body.role)) {
    return NextResponse.json({ error: "Invalid role." }, { status: 400 });
  }
  if (body.id === user.id && body.active === false) {
    return NextResponse.json({ error: "You cannot deactivate your own active session." }, { status: 400 });
  }

  const target = await queryOne<StaffAuthRow>(
    `SELECT id, auth_user_id FROM admin_users WHERE id = ? LIMIT 1`,
    [body.id],
  );
  if (!target) return NextResponse.json({ error: "Staff account not found." }, { status: 404 });

  if (body.resetTotp && target.auth_user_id) {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: factors, error: listError } =
      await supabaseAdmin.auth.admin.mfa.listFactors({ userId: target.auth_user_id });
    if (listError) throw listError;
    for (const factor of factors.factors.filter((candidate) => candidate.factor_type === "totp")) {
      const { error } = await supabaseAdmin.auth.admin.mfa.deleteFactor({
        id: factor.id,
        userId: target.auth_user_id,
      });
      if (error) throw error;
    }
  }

  const updates: string[] = [];
  const params: unknown[] = [];
  if (body.role) {
    updates.push("role = ?");
    params.push(body.role);
  }
  if (typeof body.active === "boolean") {
    if (body.active && target.auth_user_id) {
      const supabaseAdmin = createSupabaseAdminClient();
      const { error } = await supabaseAdmin.auth.admin.updateUserById(target.auth_user_id, { ban_duration: "none" });
      if (error) throw error;
    }
    updates.push("active = ?");
    params.push(body.active ? 1 : 0);
  }
  if (body.resetTotp) {
    updates.push("totp_enabled = 0, totp_secret = NULL");
  }
  if (!updates.length) {
    return NextResponse.json({ error: "No updates specified." }, { status: 400 });
  }

  params.push(body.id);
  await executeSql(`UPDATE admin_users SET ${updates.join(", ")} WHERE id = ?`, params);

  if (body.active === false && target.auth_user_id) {
    const supabaseAdmin = createSupabaseAdminClient();
    const { error } = await supabaseAdmin.auth.admin.updateUserById(target.auth_user_id, {
      ban_duration: "876000h",
    });
    if (error) throw error;
  }

  await logAdminActivity({
    userId: user.id,
    actorName: user.name,
    action: "staff.updated",
    entityType: "admin_user",
    entityId: body.id,
    details: `Updated staff account #${body.id}`,
  });

  return NextResponse.json({ ok: true });
}
