"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { designSchema, type DesignInput } from "./schema";

export type DesignResult = { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * حفظ اختيارات التصميم في جلسة التصميم الحالية للمشروع.
 * يتحقق أن كل خيار موجود ومفعّل ومن الفئة الصحيحة (لا يُقبل معرّف من فئة أخرى).
 */
export async function saveDesign(projectId: string, input: DesignInput): Promise<DesignResult> {
  if (!z.uuid().safeParse(projectId).success) return { ok: false, error: "مشروع غير صالح." };
  const profile = await requireUser(`/account/projects/${projectId}/design`);
  const parsed = designSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { ok: false, error: "أكمل الاختيارات المطلوبة.", fieldErrors };
  }
  const d = parsed.data;
  const supabase = await createClient();

  const { data: project } = await supabase
    .from("projects")
    .select("id, customer_id, current_step, status")
    .eq("id", projectId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!project || project.customer_id !== profile.id) return { ok: false, error: "المشروع غير موجود." };

  // تحقق من أن المعرّفات من الكتالوج المفعّل وفي الفئات الصحيحة
  const optionIds = [d.styleOptionId, ...(d.colorOptionId ? [d.colorOptionId] : []), ...d.addonIds];
  const [{ data: opts }, { data: mats }, { data: apps }] = await Promise.all([
    supabase.from("design_options").select("id, category").in("id", optionIds).eq("is_active", true),
    supabase.from("materials").select("id, kind").in("id", [d.cabinetMaterialId, d.countertopMaterialId]).eq("is_active", true),
    d.applianceIds.length
      ? supabase.from("appliances").select("id").in("id", d.applianceIds).eq("is_active", true)
      : Promise.resolve({ data: [] as { id: string }[] }),
  ]);
  const cat = new Map((opts ?? []).map((o) => [o.id, o.category]));
  const kind = new Map((mats ?? []).map((m) => [m.id, m.kind]));
  if (cat.get(d.styleOptionId) !== "style") return { ok: false, error: "نمط غير صالح." };
  if (d.colorOptionId && cat.get(d.colorOptionId) !== "color") return { ok: false, error: "لون غير صالح." };
  if (d.addonIds.some((id) => cat.get(id) !== "addon")) return { ok: false, error: "إضافة غير صالحة." };
  if (kind.get(d.cabinetMaterialId) !== "cabinet") return { ok: false, error: "خامة غير صالحة." };
  if (kind.get(d.countertopMaterialId) !== "countertop") return { ok: false, error: "سطح غير صالح." };
  if ((apps ?? []).length !== d.applianceIds.length) return { ok: false, error: "جهاز غير صالح." };

  const fields = {
    style_option_id: d.styleOptionId,
    color_option_id: d.colorOptionId ?? null,
    custom_color: d.colorOptionId ? null : (d.customColor ?? null),
    cabinet_material_id: d.cabinetMaterialId,
    countertop_material_id: d.countertopMaterialId,
    notes: d.notes || null,
  };

  const { data: current } = await supabase
    .from("design_sessions")
    .select("id")
    .eq("project_id", projectId)
    .eq("is_current", true)
    .maybeSingle();

  let sessionId = current?.id;
  if (sessionId) {
    const { error } = await supabase.from("design_sessions").update(fields).eq("id", sessionId);
    if (error) return { ok: false, error: "تعذر حفظ التصميم." };
  } else {
    const { data, error } = await supabase
      .from("design_sessions")
      .insert({ ...fields, project_id: projectId, customer_id: profile.id, version: 1, is_current: true })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "تعذر حفظ التصميم." };
    sessionId = data.id;
  }

  // استبدال العناصر (الأجهزة والإضافات)
  await supabase.from("design_session_items").delete().eq("design_session_id", sessionId);
  const items = [
    ...d.applianceIds.map((id) => ({ design_session_id: sessionId!, appliance_id: id })),
    ...d.addonIds.map((id) => ({ design_session_id: sessionId!, option_id: id })),
  ];
  if (items.length) {
    const { error } = await supabase.from("design_session_items").insert(items);
    if (error) return { ok: false, error: "تعذر حفظ الأجهزة والإضافات." };
  }

  await supabase
    .from("projects")
    .update({
      current_step: Math.max(project.current_step, 5),
      status: project.status === "draft" ? "designing" : project.status,
    })
    .eq("id", projectId);

  redirect(`/account/projects/${projectId}/visualize`);
}
