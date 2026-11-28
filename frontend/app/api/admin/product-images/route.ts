import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { getSessionUser, hasPermission } from "@backend/lib/admin-auth";
import { executeSql } from "@backend/lib/postgres";

export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function detectImageType(bytes: Buffer): string | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
  if (bytes.toString("ascii", 0, 6) === "GIF87a" || bytes.toString("ascii", 0, 6) === "GIF89a") {
    return "image/gif";
  }
  return null;
}

export async function POST(request: Request) {
  const staff = await getSessionUser();
  if (!staff || !hasPermission(staff.role, "listings.edit")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES + 64 * 1024) {
    return NextResponse.json({ error: "Image must be 5 MB or smaller." }, { status: 413 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Choose a valid image file." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "Choose an image file up to 5 MB." }, { status: 400 });
  }

  const imageData = Buffer.from(await file.arrayBuffer());
  const contentType = detectImageType(imageData);
  if (!contentType || file.type !== contentType) {
    return NextResponse.json({ error: "Use a valid JPEG, PNG, WebP or GIF image." }, { status: 400 });
  }

  const id = crypto.randomUUID();
  await executeSql(
    `INSERT INTO yel.product_images (id, content_type, image_data, size_bytes)
     VALUES (?, ?, ?, ?)`,
    [id, contentType, imageData, imageData.byteLength],
  );

  return NextResponse.json({ url: `/api/product-images/${id}` }, { status: 201 });
}
