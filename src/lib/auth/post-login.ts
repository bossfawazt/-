import "server-only";

import { createClient } from "@/lib/supabase/server";
import { homePathForRole, type AppRole } from "@/types/roles";

/** الوجهة بعد الدخول: إكمال الملف والموافقة أولاً، ثم الصفحة المطلوبة أو صفحة الدور */
export async function postLoginPath(userId: string, next: string): Promise<string> {
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, data_processing_consent_at")
    .eq("id", userId)
    .maybeSingle();

  if (!profile?.full_name || !profile.data_processing_consent_at) {
    return `/account/complete-profile${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  }
  return next || homePathForRole(profile.role as AppRole);
}
