import { queryOne, type RowDataPacket } from "@backend/lib/postgres";

export const runtime = "nodejs";

type ProductImageRow = RowDataPacket & {
  content_type: string;
  image_data: Buffer;
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return new Response(null, { status: 404 });
  }

  const image = await queryOne<ProductImageRow>(
    `SELECT content_type, image_data FROM yel.product_images WHERE id = ?`,
    [id],
  );
  if (!image) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(image.image_data), {
    headers: {
      "Content-Type": image.content_type,
      "Content-Length": String(image.image_data.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
