import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { DesignCatalog, DesignValues } from "./design-form";

type Client = SupabaseClient<Database>;

export async function loadDesignCatalog(supabase: Client): Promise<DesignCatalog> {
  const [{ data: opts }, { data: mats }, { data: apps }] = await Promise.all([
    supabase.from("design_options").select("id, category, key, name_ar, description_ar, hex_color").eq("is_active", true).order("sort_order"),
    supabase.from("materials").select("id, kind, key, name_ar, description_ar").eq("is_active", true).order("sort_order"),
    supabase.from("appliances").select("id, key, name_ar").eq("is_active", true).order("sort_order"),
  ]);
  const map = (r: { id: string; name_ar: string; description_ar?: string | null; hex_color?: string | null }) => ({
    id: r.id,
    name: r.name_ar,
    description: r.description_ar ?? null,
    hex: r.hex_color ?? null,
  });
  return {
    styles: (opts ?? []).filter((o) => o.category === "style").map(map),
    colors: (opts ?? []).filter((o) => o.category === "color").map(map),
    addons: (opts ?? []).filter((o) => o.category === "addon").map(map),
    cabinetMaterials: (mats ?? []).filter((m) => m.kind === "cabinet").map(map),
    countertops: (mats ?? []).filter((m) => m.kind === "countertop").map(map),
    appliances: (apps ?? []).map(map),
  };
}

/** جلسة التصميم الحالية مع عناصرها ومفاتيحها (لبناء النموذج ثلاثي الأبعاد) */
export async function loadCurrentDesign(supabase: Client, projectId: string) {
  const { data: session } = await supabase
    .from("design_sessions")
    .select(
      "id, custom_color, notes, style:style_option_id(id, key, name_ar), color:color_option_id(id, key, name_ar, hex_color), cabinet:cabinet_material_id(id, key, name_ar), countertop:countertop_material_id(id, key, name_ar)",
    )
    .eq("project_id", projectId)
    .eq("is_current", true)
    .maybeSingle();
  if (!session) return null;
  const { data: items } = await supabase
    .from("design_session_items")
    .select("appliance:appliance_id(id, key, name_ar), option:option_id(id, key, name_ar)")
    .eq("design_session_id", session.id);
  return {
    session,
    appliances: (items ?? []).flatMap((i) => (i.appliance ? [i.appliance] : [])),
    addons: (items ?? []).flatMap((i) => (i.option ? [i.option] : [])),
  };
}

export function toDesignValues(design: Awaited<ReturnType<typeof loadCurrentDesign>>): DesignValues {
  return {
    styleOptionId: design?.session.style?.id ?? "",
    colorOptionId: design?.session.color?.id ?? "",
    customColor: design?.session.custom_color ?? "",
    cabinetMaterialId: design?.session.cabinet?.id ?? "",
    countertopMaterialId: design?.session.countertop?.id ?? "",
    applianceIds: design?.appliances.map((a) => a.id) ?? [],
    addonIds: design?.addons.map((a) => a.id) ?? [],
    notes: design?.session.notes ?? "",
  };
}
