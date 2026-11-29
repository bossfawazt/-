"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { ROOM_IMAGE, isAcceptedImageType, roomImagePathPattern } from "@/lib/images/constraints";
import { createClient } from "@/lib/supabase/server";

export type PhotoActionResult = { ok: true } | { ok: false; error: string };

const registerSchema = z.object({
  projectId: z.uuid(),
  path: z.string().max(512),
  mimeType: z.string(),
  sizeBytes: z.number().int().positive().max(ROOM_IMAGE.maxBytes),
  width: z.number().int().positive().max(10000),
  height: z.number().int().positive().max(10000),
});

async function ownedProject(projectId: string) {
  const profile = await requireUser(`/account/projects/${projectId}/photos`);
  const supabase = await createClient();
  const { data: project } = await supabase
    .from("projects")
    .select("id, customer_id, current_step, photo_consent_at")
    .eq("id", projectId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!project || project.customer_id !== profile.id) return null;
  return { profile, project, supabase };
}

/** موافقة صريحة على معالجة صور هذا المشروع قبل أول رفع */
export async function recordPhotoConsent(projectId: string): Promise<PhotoActionResult> {
  if (!z.uuid().safeParse(projectId).success) return { ok: false, error: "مشروع غير صالح." };
  const ctx = await ownedProject(projectId);
  if (!ctx) return { ok: false, error: "المشروع غير موجود." };
  if (ctx.project.photo_consent_at) return { ok: true };
  const { error } = await ctx.supabase
    .from("projects")
    .update({ photo_consent_at: new Date().toISOString() })
    .eq("id", projectId);
  return error ? { ok: false, error: "تعذر حفظ الموافقة." } : { ok: true };
}

/**
 * تسجيل صورة رُفعت مباشرة من المتصفح إلى التخزين الخاص.
 * التخزين نفسه يمنع الرفع خارج مجلد المستخدم (RLS)، وهنا نتحقق مجدداً من المسار والنوع والعدد.
 */
export async function registerRoomImage(input: z.input<typeof registerSchema>): Promise<PhotoActionResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "بيانات الصورة غير صالحة." };
  const { projectId, path, mimeType, sizeBytes, width, height } = parsed.data;
  if (!isAcceptedImageType(mimeType)) return { ok: false, error: "نوع الصورة غير مدعوم." };

  const ctx = await ownedProject(projectId);
  if (!ctx) return { ok: false, error: "المشروع غير موجود." };
  if (!ctx.project.photo_consent_at) return { ok: false, error: "يلزم الموافقة على معالجة الصور أولاً." };
  if (!roomImagePathPattern(ctx.profile.id, projectId).test(path)) {
    return { ok: false, error: "مسار الصورة غير صالح." };
  }

  const { count } = await ctx.supabase
    .from("room_images")
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId)
    .eq("kind", "room");
  if ((count ?? 0) >= ROOM_IMAGE.maxCount) {
    await ctx.supabase.storage.from(ROOM_IMAGE.bucket).remove([path]);
    return { ok: false, error: `الحد الأقصى ${ROOM_IMAGE.maxCount} صور.` };
  }

  // التأكد أن الملف موجود فعلاً في مجلد المستخدم
  const { error: signError } = await ctx.supabase.storage.from(ROOM_IMAGE.bucket).createSignedUrl(path, 60);
  if (signError) return { ok: false, error: "لم يكتمل رفع الصورة. أعد المحاولة." };

  const { error } = await ctx.supabase.from("room_images").insert({
    project_id: projectId,
    uploaded_by: ctx.profile.id,
    kind: "room",
    bucket: ROOM_IMAGE.bucket,
    storage_path: path,
    mime_type: mimeType,
    size_bytes: sizeBytes,
    width,
    height,
    sort_order: count ?? 0,
  });
  if (error) return { ok: false, error: "تعذر حفظ الصورة." };

  revalidatePath(`/account/projects/${projectId}/photos`);
  return { ok: true };
}

export async function deleteRoomImage(projectId: string, imageId: string): Promise<PhotoActionResult> {
  if (!z.uuid().safeParse(projectId).success || !z.uuid().safeParse(imageId).success) {
    return { ok: false, error: "طلب غير صالح." };
  }
  const ctx = await ownedProject(projectId);
  if (!ctx) return { ok: false, error: "المشروع غير موجود." };

  const { data: image } = await ctx.supabase
    .from("room_images")
    .select("id, storage_path")
    .eq("id", imageId)
    .eq("project_id", projectId)
    .eq("kind", "room")
    .maybeSingle();
  if (!image) return { ok: false, error: "الصورة غير موجودة." };

  await ctx.supabase.storage.from(ROOM_IMAGE.bucket).remove([image.storage_path]);
  const { error } = await ctx.supabase.from("room_images").delete().eq("id", imageId);
  if (error) return { ok: false, error: "تعذر حذف الصورة." };

  revalidatePath(`/account/projects/${projectId}/photos`);
  return { ok: true };
}

/** الانتقال إلى خطوة المقاسات بعد رفع الحد الأدنى من الصور */
export async function finishPhotosStep(formData: FormData) {
  const projectId = String(formData.get("projectId") ?? "");
  if (!z.uuid().safeParse(projectId).success) redirect("/account");
  const ctx = await ownedProject(projectId);
  if (!ctx) redirect("/account");

  const { count } = await ctx.supabase
    .from("room_images")
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId)
    .eq("kind", "room");
  if ((count ?? 0) < ROOM_IMAGE.minCount) redirect(`/account/projects/${projectId}/photos?error=min`);

  if (ctx.project.current_step < 3) {
    await ctx.supabase.from("projects").update({ current_step: 3 }).eq("id", projectId);
  }
  redirect(`/account/projects/${projectId}/measurements`);
}
