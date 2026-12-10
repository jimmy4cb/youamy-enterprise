import { NextResponse } from "next/server";
import {
  getSessionUser,
  hasPermission,
  logAdminActivity,
} from "@backend/lib/admin-auth";
import { withTransaction } from "@backend/lib/postgres";
import type { RowDataPacket } from "@backend/lib/postgres";

type ProductRow = RowDataPacket & {
  id: string;
  title: string;
};

type OrderHistoryRow = RowDataPacket & {
  total: string | number;
};

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const staff = await getSessionUser();

  if (!staff || !hasPermission(staff.role, "listings.delete")) {
    return NextResponse.json(
      { error: "Only a Super Admin can permanently delete listings." },
      { status: 403 },
    );
  }

  const { id } = await context.params;

  if (!id?.trim()) {
    return NextResponse.json(
      { error: "A valid product ID is required." },
      { status: 400 },
    );
  }

  try {
    const deletedProduct = await withTransaction(async (conn) => {
      const [products] = await conn.query<ProductRow[]>(
        `SELECT id, title
         FROM products
         WHERE id = ?
         FOR UPDATE`,
        [id],
      );

      const product = products[0];

      if (!product) {
        return { error: "Product not found.", status: 404 as const };
      }

      const [history] = await conn.query<OrderHistoryRow[]>(
        `SELECT COUNT(*) AS total
         FROM order_items
         WHERE product_id = ?`,
        [id],
      );

      if (Number(history[0]?.total || 0) > 0) {
        return {
          error:
            "This listing has order history and cannot be permanently deleted. Archive it instead.",
          status: 409 as const,
        };
      }

      await conn.execute(
        `DELETE FROM products WHERE id = ?`,
        [id],
      );

      return {
        id: product.id,
        title: product.title,
        status: 200 as const,
      };
    });

    if ("error" in deletedProduct) {
      return NextResponse.json(
        { error: deletedProduct.error },
        { status: deletedProduct.status },
      );
    }

    await logAdminActivity({
      userId: staff.id,
      actorName: staff.name,
      action: "product.permanently_deleted",
      entityType: "product",
      entityId: deletedProduct.id,
      details: `Permanently deleted listing: ${deletedProduct.title}`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Permanent product deletion failed:", error);

    return NextResponse.json(
      { error: "Could not permanently delete this listing." },
      { status: 500 },
    );
  }
}
