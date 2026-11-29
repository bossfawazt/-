"use client";

import { ROOM_IMAGE, fitWithin } from "./constraints";

export type CompressedImage = { blob: Blob; width: number; height: number; type: "image/webp" | "image/jpeg" };

/**
 * يضغط الصورة في المتصفح قبل الرفع: يصغّرها إلى 2048px كحد أقصى ويحوّلها إلى WebP
 * (أو JPEG إن لم يدعم المتصفح WebP). يزيل أيضاً بيانات EXIF مثل موقع التصوير.
 */
export async function compressImage(file: File): Promise<CompressedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = fitWithin(bitmap.width, bitmap.height, ROOM_IMAGE.maxDimension);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas-unavailable");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const toBlob = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  const webp = await toBlob("image/webp", 0.82);
  if (webp && webp.type === "image/webp") return { blob: webp, width, height, type: "image/webp" };
  const jpeg = await toBlob("image/jpeg", 0.85);
  if (!jpeg) throw new Error("encode-failed");
  return { blob: jpeg, width, height, type: "image/jpeg" };
}
