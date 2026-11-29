import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { postLoginPath } from "@/lib/auth/post-login";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/validation/schemas";

const EMAIL_OTP_TYPES: EmailOtpType[] = ["magiclink", "signup", "email", "invite", "recovery", "email_change"];

/**
 * وجهة رابط الدخول المرسل بالبريد.
 * يدعم صيغتين: ?code= (تدفق PKCE الافتراضي) و ?token_hash=&type= (قوالب مخصصة لاحقاً).
 * رابط PKCE يعمل فقط في المتصفح نفسه الذي طلب الرابط.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNextPath(url.searchParams.get("next"));
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?error=${reason}`, url.origin));

  if (!isSupabaseConfigured()) return fail("link");

  const supabase = await createClient();
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  let userId: string | undefined;
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return fail(/verifier/i.test(error.message) ? "link_device" : "link");
    userId = data.user?.id;
  } else if (tokenHash && type && EMAIL_OTP_TYPES.includes(type)) {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) return fail("link");
    userId = data.user?.id;
  } else {
    return fail("link");
  }

  if (!userId) return fail("link");
  return NextResponse.redirect(new URL(await postLoginPath(userId, next), url.origin));
}
