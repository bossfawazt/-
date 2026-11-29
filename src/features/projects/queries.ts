import "server-only";

import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/** مشروع يملكه المستخدم الحالي (RLS تمنع غيره)؛ وإلا 404 */
export async function getOwnedProject(projectId: string, nextPath: string) {
  const profile = await requireUser(nextPath);
  if (!isUuid(projectId)) notFound();
  const supabase = await createClient();
  const { data: project } = await supabase
    .from("projects")
    .select("id, name, customer_id, status, current_step, photo_consent_at, district")
    .eq("id", projectId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!project || project.customer_id !== profile.id) notFound();
  return { profile, project, supabase };
}
