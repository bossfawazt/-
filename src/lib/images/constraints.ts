/** قيود صور الغرفة — مشتركة بين المتصفح والخادم */
export const ROOM_IMAGE = {
  minCount: 3,
  maxCount: 5,
  maxBytes: 10 * 1024 * 1024, // حد الحاوية في Supabase
  maxDimension: 2048, // أكبر ضلع بعد الضغط
  acceptedTypes: ["image/jpeg", "image/png", "image/webp"] as const,
  bucket: "room-images",
} as const;

export type AcceptedImageType = (typeof ROOM_IMAGE.acceptedTypes)[number];

export function isAcceptedImageType(type: string): type is AcceptedImageType {
  return (ROOM_IMAGE.acceptedTypes as readonly string[]).includes(type);
}

/** المسار المسموح في التخزين: {customerId}/{projectId}/{uuid}.{ext} */
export function roomImagePathPattern(customerId: string, projectId: string): RegExp {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${esc(customerId)}/${esc(projectId)}/[0-9a-f-]{36}\\.(jpg|png|webp)$`);
}

/** أبعاد الصورة بعد التصغير مع الحفاظ على النسبة */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  if (width <= max && height <= max) return { width, height };
  const scale = max / Math.max(width, height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
