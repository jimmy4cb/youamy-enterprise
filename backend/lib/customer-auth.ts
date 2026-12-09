import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import type { ResultSetHeader, RowDataPacket } from "@backend/lib/postgres";
import { executeSql, queryOne, toPostgresDatetime, withTransaction } from "./postgres";
import { createSupabaseServerClient } from "./supabase/server";

export const CUSTOMER_SESSION_COOKIE = "yel_client_session";

export type CustomerUser = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  loyalty_tier: "standard" | "corporate" | "vip";
  city: string;
};

interface CustomerRow extends RowDataPacket {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  password_hash: string | null;
  auth_user_id: string | null;
  loyalty_tier: "standard" | "corporate" | "vip";
  city: string;
  active: number;
}

function toCustomerUser(row: CustomerRow): CustomerUser {
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    loyalty_tier: row.loyalty_tier,
    city: row.city || "",
  };
}

export function normalizePhone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s()-]/g, "");
  if (/^0[17]\d{8}$/.test(cleaned)) return `+254${cleaned.slice(1)}`;
  if (/^254[17]\d{8}$/.test(cleaned)) return `+${cleaned}`;
  return cleaned;
}

export async function getCurrentCustomer(): Promise<CustomerUser | null> {
  const supabase = await createSupabaseServerClient();
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (session) {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error) throw error;
    if (!user) return null;
    const row = await queryOne<CustomerRow>(
      `SELECT id, full_name, email, phone, loyalty_tier, city, active
       FROM customers
       WHERE auth_user_id = ? AND active = 1
       LIMIT 1`,
      [user.id],
    );
    return row ? toCustomerUser(row) : null;
  }

  const cookieStore = await cookies();
  const sessionId = cookieStore.get(CUSTOMER_SESSION_COOKIE)?.value;
  if (!sessionId) return null;

  const row = await queryOne<CustomerRow>(
    `SELECT c.id, c.full_name, c.email, c.phone, c.loyalty_tier, c.city, c.active
     FROM customer_sessions s
     JOIN customers c ON c.id = s.customer_id
     WHERE s.id = ? AND s.expires_at > UTC_TIMESTAMP(3) AND c.active = 1
       AND c.auth_user_id IS NULL
     LIMIT 1`,
    [sessionId],
  );
  if (!row) return null;

  return toCustomerUser(row);
}

export async function getCustomerByAuthUserId(authUserId: string): Promise<CustomerUser | null> {
  const row = await queryOne<CustomerRow>(
    `SELECT id, full_name, email, phone, loyalty_tier, city, active
     FROM customers
     WHERE auth_user_id = ? AND active = 1
     LIMIT 1`,
    [authUserId],
  );
  return row ? toCustomerUser(row) : null;
}

export async function getCustomerAuthByPhone(rawPhone: string): Promise<{ authUserId: string; email: string } | null> {
  const phone = normalizePhone(rawPhone);
  const row = await queryOne<Pick<CustomerRow, "auth_user_id" | "email">>(
    `SELECT auth_user_id, email
     FROM customers
     WHERE (phone = ? OR phone = ?) AND auth_user_id IS NOT NULL AND active = 1
     LIMIT 1`,
    [rawPhone.trim(), phone],
  );
  if (!row?.auth_user_id || !row.email) return null;
  return { authUserId: row.auth_user_id, email: row.email };
}

export async function linkCustomerEmail(customerId: string, email: string, authUserId: string): Promise<void> {
  await withTransaction(async (conn) => {
    const [result] = await conn.execute<ResultSetHeader>(
      `UPDATE customers
       SET email = ?, auth_user_id = ?, password_hash = NULL
       WHERE id = ? AND email IS NULL AND auth_user_id IS NULL`,
      [email, authUserId, customerId],
    );
    if (result.affectedRows !== 1) {
      throw new Error("Customer account changed before the email could be linked.");
    }
    await conn.execute(`DELETE FROM customer_sessions WHERE customer_id = ?`, [customerId]);
  });
}

export async function createCustomerSession(customerId: string): Promise<string> {
  const sessionId = crypto.randomBytes(32).toString("hex");
  const expiresAt = toPostgresDatetime(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000));
  await executeSql(`DELETE FROM customer_sessions WHERE expires_at <= UTC_TIMESTAMP(3)`);
  await executeSql(
    `INSERT INTO customer_sessions (id, customer_id, expires_at) VALUES (?, ?, ?)`,
    [sessionId, customerId, expiresAt],
  );
  return sessionId;
}

export async function registerCustomer(params: {
  fullName: string;
  email?: string;
  phone?: string;
  password: string;
  city?: string;
  authUserId?: string;
}): Promise<CustomerUser> {
  const email = params.email?.trim().toLowerCase() || null;
  const phone = params.phone?.trim() ? normalizePhone(params.phone) : null;
  if (!email && !phone) {
    throw new Error("Provide at least an email address or phone number.");
  }
  if (email && !params.authUserId) {
    throw new Error("Email accounts must be registered with Supabase Auth.");
  }
  if (params.password.length < 8) {
    throw new Error("Password must be at least 8 characters.");
  }

  const passwordHash = params.authUserId ? null : await bcrypt.hash(params.password, 10);
  const customerId = crypto.randomUUID();

  await withTransaction(async (conn) => {
    if (email) {
      const [existingEmail] = await conn.query<RowDataPacket[]>(
        `SELECT id FROM customers WHERE LOWER(email) = LOWER(?) LIMIT 1`,
        [email],
      );
      if (existingEmail.length > 0) {
        throw new Error("An account already exists with this email address.");
      }
    }
    if (phone) {
      const [existingPhone] = await conn.query<RowDataPacket[]>(
        `SELECT id FROM customers WHERE phone = ? LIMIT 1`,
        [phone],
      );
      if (existingPhone.length > 0) {
        throw new Error("An account already exists with this phone number.");
      }
    }

    await conn.execute(
      `INSERT INTO customers (id, full_name, email, phone, password_hash, auth_user_id, loyalty_tier, city)
       VALUES (?, ?, ?, ?, ?, ?, 'standard', ?)`,
      [customerId, params.fullName.trim(), email, phone, passwordHash, params.authUserId || null, params.city?.trim() || ""],
    );
    await conn.execute(
      `INSERT INTO carts (id, customer_id) VALUES (?, ?)`,
      [crypto.randomUUID(), customerId],
    );
  });

  return {
    id: customerId,
    full_name: params.fullName.trim(),
    email,
    phone,
    loyalty_tier: "standard",
    city: params.city?.trim() || "",
  };
}

export async function authenticateCustomer(identifier: string, password: string): Promise<CustomerUser | null> {
  const trimmed = identifier.trim();
  if (trimmed.includes("@")) return null;
  const normalizedPhone = normalizePhone(trimmed);

  const row = await queryOne<CustomerRow>(
    `SELECT id, full_name, email, phone, password_hash, loyalty_tier, city, active
     FROM customers
     WHERE email IS NULL AND auth_user_id IS NULL AND password_hash IS NOT NULL
       AND (phone = ? OR phone = ?) AND active = 1
     LIMIT 1`,
    [trimmed, normalizedPhone],
  );
  if (!row) return null;
  const ok = await bcrypt.compare(password, row.password_hash!);
  if (!ok) return null;

  return toCustomerUser(row);
}

