"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type SnapshotResult = { ok: true } | { ok: false; error: string };
const BUCKET = "generated-designs";

/** تسجيل لقطة واقع معزز رُفعت من المتصفح إلى مجلد المستخدم */
export async function registerArSnapshot(projectId: string, path: string): Promise<SnapshotResult> {
  if (!z.uuid().safeParse(projectId).success) return { ok: false, error: "مشروع غير صالح." };
  const profile = await requireUser(`/account/projects/${projectId}/visualize`);
  const expected = new RegExp(`^${profile.id}/ar/${projectId}/[0-9a-f-]{36}\\.jpg$`);
  if (!expected.test(path)) return { ok: false, error: "مسار غير صالح." };

  const supabase = await createClient();
  const { data: session } = await supabase
    .from("design_sessions")
    .select("id")
    .eq("project_id", projectId)
    .eq("is_current", true)
    .maybeSingle();
  if (!session) return { ok: false, error: "اختر التصميم أولاً." };

  const { count } = await supabase
    .from("generated_designs")
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId)
    .eq("provider", "ar_snapshot");
  if ((count ?? 0) >= 12) {
    await supabase.storage.from(BUCKET).remove([path]);
    return { ok: false, error: "وصلت إلى الحد الأقصى (12 صورة). احذف صورة قديمة أولاً." };
  }

  const { error: signErr } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60);
  if (signErr) return { ok: false, error: "لم يكتمل رفع الصورة." };

  const { error } = await supabase.from("generated_designs").insert({
    design_session_id: session.id,
    project_id: projectId,
    customer_id: profile.id,
    provider: "ar_snapshot",
    model: "camera-overlay",
    status: "succeeded",
    storage_path: path,
  });
  if (error) return { ok: false, error: "تعذر حفظ الصورة." };
  revalidatePath(`/account/projects/${projectId}/visualize`);
  return { ok: true };
}

export async function deleteArSnapshot(projectId: string, id: string): Promise<SnapshotResult> {
  if (!z.uuid().safeParse(projectId).success || !z.uuid().safeParse(id).success) return { ok: false, error: "طلب غير صالح." };
  await requireUser(`/account/projects/${projectId}/visualize`);
  const supabase = await createClient();
  const { data: row } = await supabase
    .from("generated_designs")
    .select("id, storage_path")
    .eq("id", id)
    .eq("project_id", projectId)
    .eq("provider", "ar_snapshot")
    .maybeSingle();
  if (!row) return { ok: false, error: "الصورة غير موجودة." };
  if (row.storage_path) await supabase.storage.from(BUCKET).remove([row.storage_path]);
  const { error } = await supabase.from("generated_designs").delete().eq("id", id);
  if (error) return { ok: false, error: "تعذر الحذف." };
  revalidatePath(`/account/projects/${projectId}/visualize`);
  return { ok: true };
}
