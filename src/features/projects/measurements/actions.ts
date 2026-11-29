"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { POINT_KINDS, SHAPE_WALLS, measurementsSchema, type MeasurementsInput } from "./schema";

export type MeasurementsResult = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * حفظ قياسات العميل (تقديرية). سجل واحد لكل مشروع؛ القياس النهائي يسجله الفني لاحقاً.
 * goNext=true ينقل المشروع إلى خطوة اختيار التصميم.
 */
export async function saveMeasurements(projectId: string, input: MeasurementsInput, goNext: boolean): Promise<MeasurementsResult> {
  if (!z.uuid().safeParse(projectId).success) return { ok: false, error: "مشروع غير صالح." };
  const profile = await requireUser(`/account/projects/${projectId}/measurements`);

  const parsed = measurementsSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path.join(".")] ??= issue.message;
    return { ok: false, error: "راجع الحقول المظللة.", fieldErrors };
  }
  const m = parsed.data;

  const supabase = await createClient();
  const { data: project } = await supabase
    .from("projects")
    .select("id, customer_id, current_step")
    .eq("id", projectId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!project || project.customer_id !== profile.id) return { ok: false, error: "المشروع غير موجود." };

  // الجدران غير المستخدمة في الشكل المختار تُحفظ فارغة حتى لا تبقى قيم قديمة
  const used = SHAPE_WALLS[m.kitchen_shape];
  const row = {
    project_id: projectId,
    source: "customer" as const,
    recorded_by: profile.id,
    kitchen_shape: m.kitchen_shape,
    wall_a_cm: used.includes("a") ? (m.wall_a_cm ?? null) : null,
    wall_b_cm: used.includes("b") ? (m.wall_b_cm ?? null) : null,
    wall_c_cm: used.includes("c") ? (m.wall_c_cm ?? null) : null,
    ceiling_height_cm: m.ceiling_height_cm ?? null,
    window_sill_height_cm: m.window_sill_height_cm ?? null,
    notes: m.notes || null,
    ...Object.fromEntries(POINT_KINDS.map((k) => [k, m[k]])),
  };

  const { data: existing } = await supabase
    .from("room_measurements")
    .select("id")
    .eq("project_id", projectId)
    .eq("source", "customer")
    .maybeSingle();
  const { error } = existing
    ? await supabase.from("room_measurements").update(row).eq("id", existing.id)
    : await supabase.from("room_measurements").insert(row);
  if (error) return { ok: false, error: "تعذر حفظ المقاسات. حاول مرة أخرى." };

  if (goNext) {
    if (project.current_step < 4) await supabase.from("projects").update({ current_step: 4 }).eq("id", projectId);
    redirect(`/account/projects/${projectId}?saved=measurements`);
  }
  return { ok: true };
}
