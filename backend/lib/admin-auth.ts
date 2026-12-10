
import type { RowDataPacket } from "@backend/lib/postgres";
import { executeSql, queryOne, queryRows } from "./postgres";
import { bindDatabaseRoleForAdmin } from "./postgres/role-context";
import { createSupabaseServerClient } from "./supabase/server";

export type AdminRole =
  | "super_admin"
  | "listings_admin"
  | "orders_admin"
  | "support_agent"
  | "content_editor";

export type AdminUser = {
  id: number;
  name: string;
  email: string;
  role: AdminRole;
  active: boolean;
};

const rolePermissions: Record<AdminRole, readonly string[]> = {
  super_admin: ["*"],

  listings_admin: [
    "listings.read",
    "listings.edit",
    "listings.status",
    "listings.archive",
    "clients.limited",
  ],

  orders_admin: [
    "orders.read",
    "orders.edit",
    "orders.refund",
    "clients.limited",
  ],

  support_agent: [
    "enquiries.read",
    "enquiries.create",
    "enquiries.reply",
    "orders.read",
    "clients.limited",
  ],

  content_editor: [
    "content.edit",
    "chatbot.edit",
    "listings.read",
  ],
};

export function hasPermission(
  role: AdminRole,
  permission: string,
): boolean {
  const permissions = rolePermissions[role];

  return (
    permissions?.includes("*") === true ||
    permissions?.includes(permission) === true
  );
}

export function canAccessAdminSection(
  role: AdminRole,
  section: string,
): boolean {
  if (role === "super_admin") return true;

  const sectionPermissions: Record<string, string> = {
    dashboard: "listings.read",
    listings: "listings.read",
    jobs: "listings.read",
    staff: "staff.read",
    orders: "orders.read",
    enquiries: "enquiries.read",
    appointments: "enquiries.read",
    applications: "enquiries.read",
    content: "content.edit",
    settings: "settings.edit",
    activity: "activity.read",
  };

  return hasPermission(
    role,
    sectionPermissions[section] || "",
  );
}

interface SessionUserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  role: AdminRole;
}

export async function getSessionUser(): Promise<AdminUser | null> {
  const supabase = await createSupabaseServerClient();

  const {
    data: authResult,
    error: authError,
  } = await supabase.auth.getUser();

  if (authError?.name === "AuthSessionMissingError") {
    return null;
  }

  if (authError) throw authError;
  if (!authResult.user) return null;

  const {
    data: assurance,
    error: assuranceError,
  } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (assuranceError) throw assuranceError;

  if (
    assurance.nextLevel === "aal2" &&
    assurance.currentLevel !== "aal2"
  ) {
    return null;
  }

  const row = await queryOne<SessionUserRow>(
    `SELECT id, name, email, role
     FROM admin_users
     WHERE auth_user_id = ? AND active = 1
     LIMIT 1`,
    [authResult.user.id],
  );

  if (!row) return null;

  bindDatabaseRoleForAdmin(
    row.role,
    Number(row.id),
  );

  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    role: row.role,
    active: true,
  };
}

export async function logAdminActivity(params: {
  userId?: number | null;
  actorName?: string;
  action: string;
  entityType?: string;
  entityId?: string | number | null;
  details?: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    await executeSql(
      `INSERT INTO activity_log
       (user_id, actor_name, action, entity_type, entity_id, details, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        params.userId ?? null,
        params.actorName ?? "System",
        params.action,
        params.entityType ?? "system",
        params.entityId !== undefined && params.entityId !== null
          ? String(params.entityId)
          : null,
        (params.details ?? "").slice(0, 500),
        params.metadata
          ? JSON.stringify(params.metadata)
          : null,
      ],
    );
  } catch (error) {
    console.error("Failed to write activity_log:", error);
  }
}

export async function listRecentActivity(limit = 100) {
  return queryRows(
    `SELECT
       id,
       user_id,
       actor_name,
       action,
       entity_type,
       entity_id,
       details,
       metadata,
       created_at
     FROM activity_log
     ORDER BY created_at DESC, id DESC
     LIMIT ?`,
    [limit],
  );
}
