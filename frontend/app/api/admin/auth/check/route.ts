import { NextResponse } from "next/server";
import { getSessionUser } from "@backend/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getSessionUser();

    if (!user) {
      return NextResponse.json(
        { error: "This account is not authorized for the staff workspace." },
        { status: 403 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const err = error as {
      name?: string;
      message?: string;
      status?: number;
      code?: string;
      cause?: {
        name?: string;
        message?: string;
        code?: string;
      };
    };

    console.error("ADMIN AUTH CHECK DIAGNOSTIC:", {
      name: err.name,
      message: err.message,
      status: err.status,
      code: err.code,
      causeName: err.cause?.name,
      causeMessage: err.cause?.message,
      causeCode: err.cause?.code,
    });

    return NextResponse.json(
      { error: "Staff authentication check failed. Check the server diagnostic log." },
      { status: 500 }
    );
  }
}
