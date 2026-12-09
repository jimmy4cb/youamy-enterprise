
import { NextResponse } from "next/server";
import type { RowDataPacket } from "@backend/lib/postgres";
import { queryOne } from "@backend/lib/postgres";
import { createSupabaseServerClient } from "@backend/lib/supabase/server";

export const dynamic = "force-dynamic";

interface StaffRecoveryRow extends RowDataPacket {
  id: number;
}

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user?.email) {
      return NextResponse.json(
        { error: "Please verify your recovery code first." },
        { status: 401 }
      );
    }

    const email = data.user.email.trim().toLowerCase();

    const staff = await queryOne<StaffRecoveryRow>(
      `SELECT id
       FROM admin_users
       WHERE auth_user_id = ?
         AND LOWER(email) = ?
         AND active = 1
       LIMIT 1`,
      [data.user.id, email]
    );

    if (!staff) {
      return NextResponse.json(
        { error: "This account is not authorized for staff password recovery." },
        { status: 403 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin recovery check failed:", error);

    return NextResponse.json(
      { error: "Could not verify your staff account." },
      { status: 500 }
    );
  }
}
