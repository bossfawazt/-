"use server";

import { redirect } from "next/navigation";
import { isDevLoginEnabled } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { credentialMethods, getAuthMethods, type CredentialMethod } from "@/lib/auth/methods";
import { postLoginPath } from "@/lib/auth/post-login";
import { mapAuthError } from "./auth-errors";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import { emailSchema, otpSchema, profileCompletionSchema, safeNextPath, saudiMobileSchema } from "@/lib/validation/schemas";
import { fieldErrorsFrom, formValues, type FormValues } from "@/lib/forms";
import { APP_ROLES, homePathForRole, type AppRole } from "@/types/roles";

export type AuthChannel = CredentialMethod;

export type AuthFormState = {
  step: "request" | "verify";
  channel: AuthChannel;
  /** القيمة المعتمدة بعد التحقق: رقم بصيغة دولية أو بريد بأحرف صغيرة */
  identifier?: string;
  /** ما كتبه المستخدم كما هو، ليُعاد عرضه عند الخطأ */
  raw?: string;
  error?: string;
  info?: string;
};

const NOT_CONFIGURED = "خدمة الدخول غير مفعلة بعد: يلزم إعداد Supabase (راجع README).";


function defaultChannel(): AuthChannel {
  return credentialMethods(getAuthMethods())[0] ?? "email";
}

function readChannel(formData: FormData): AuthChannel | null {
  const channel = String(formData.get("channel") ?? "");
  const allowed = credentialMethods(getAuthMethods());
  return allowed.includes(channel as AuthChannel) ? (channel as AuthChannel) : null;
}

/** يتحقق من المُعرّف حسب القناة ويعيد القيمة المعتمدة أو رسالة الخطأ */
function parseIdentifier(channel: AuthChannel, raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const parsed = channel === "phone" ? saudiMobileSchema.safeParse(raw) : emailSchema.safeParse(raw);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: parsed.error.issues[0]?.message ?? "قيمة غير صحيحة" };
}

function confirmUrl(next: string): string {
  const url = new URL("/auth/confirm", publicEnv.siteUrl);
  if (next) url.searchParams.set("next", next);
  return url.toString();
}

/** الخطوة 1: إرسال رمز التحقق إلى الجوال أو البريد */
export async function requestOtp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const channel = readChannel(formData) ?? defaultChannel();
  if (!isSupabaseConfigured()) return { step: "request", channel, error: NOT_CONFIGURED };
  if (!readChannel(formData)) return { step: "request", channel, error: "طريقة الدخول غير متاحة." };

  const raw = String(formData.get("identifier") ?? "").slice(0, 160);
  const id = parseIdentifier(channel, raw);
  if (!id.ok) return { step: "request", channel, raw, error: id.error };

  const supabase = await createClient();
  const { error } =
    channel === "phone"
      ? await supabase.auth.signInWithOtp({ phone: id.value, options: { channel: "sms" } })
      : await supabase.auth.signInWithOtp({
          email: id.value,
          options: {
            shouldCreateUser: true,
            // رسالة Supabase الافتراضية تحمل رابط دخول يعود إلى هذا المسار
            emailRedirectTo: confirmUrl(safeNextPath(formData.get("next"))),
          },
        });
  if (error) return { step: "request", channel, raw, error: mapAuthError(error.message, error.code, channel) };

  return {
    step: "verify",
    channel,
    identifier: id.value,
    info:
      channel === "phone"
        ? "أرسلنا رمز التحقق إلى جوالك."
        : "أرسلنا رابط الدخول إلى بريدك. افتحه من هذا الجهاز والمتصفح نفسه. تحقق أيضاً من مجلد الرسائل غير المرغوبة.",
  };
}

/** الخطوة 2: التحقق من الرمز وإنشاء الجلسة */
export async function verifyOtp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const channel = readChannel(formData);
  if (!channel) return { step: "request", channel: defaultChannel(), error: "طريقة الدخول غير متاحة." };
  if (!isSupabaseConfigured()) return { step: "request", channel, error: NOT_CONFIGURED };

  const id = parseIdentifier(channel, String(formData.get("identifier") ?? ""));
  if (!id.ok) return { step: "request", channel, error: channel === "phone" ? "أعد إدخال رقم الجوال." : "أعد إدخال البريد الإلكتروني." };
  const token = otpSchema.safeParse(formData.get("token"));
  if (!token.success) return { step: "verify", channel, identifier: id.value, error: token.error.issues[0]?.message };

  const supabase = await createClient();
  const { data, error } =
    channel === "phone"
      ? await supabase.auth.verifyOtp({ phone: id.value, token: token.data, type: "sms" })
      : await supabase.auth.verifyOtp({ email: id.value, token: token.data, type: "email" });
  if (error || !data.user) {
    return { step: "verify", channel, identifier: id.value, error: mapAuthError(error?.message, error?.code, channel) };
  }

  await redirectAfterLogin(data.user.id, safeNextPath(formData.get("next")));
  return { step: "verify", channel };
}

async function redirectAfterLogin(userId: string, next: string): Promise<never> {
  redirect(await postLoginPath(userId, next));
}

export type ProfileFormState = { error?: string; fieldErrors?: Record<string, string>; values?: FormValues };

/** إكمال الملف الشخصي + موافقة معالجة البيانات (إلزامية) والتسويق (اختيارية ومستقلة) */
export async function completeProfile(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect("/login");

  const parsed = profileCompletionSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email") || undefined,
    consent: formData.get("consent") ?? undefined,
    marketingConsent: formData.get("marketingConsent") ?? undefined,
  });
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsFrom(parsed.error.issues), values: formValues(formData) };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      email: parsed.data.email ?? null,
      data_processing_consent_at: new Date().toISOString(),
      marketing_consent: parsed.data.marketingConsent === "on",
    })
    .eq("id", userId);
  if (error) return { error: "تعذر حفظ البيانات. حاول مرة أخرى.", values: formValues(formData) };

  await redirectAfterLogin(userId, safeNextPath(formData.get("next")));
  return {};
}

export type GuestFormState = { error?: string };

/**
 * الدخول كزائر: جلسة حقيقية دون بريد أو جوال (Supabase Anonymous Sign-in).
 * الزائر عميل عادي تحكمه نفس صلاحيات RLS، ويمكن ربط حسابه ببريد أو جوال لاحقاً.
 */
export async function guestLogin(_prev: GuestFormState, formData: FormData): Promise<GuestFormState> {
  if (!getAuthMethods().includes("guest")) return { error: "الدخول كزائر غير متاح حالياً." };
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.user) {
    const m = `${error?.message ?? ""} ${error?.code ?? ""}`.toLowerCase();
    if (m.includes("anonymous") && m.includes("disabled")) {
      return { error: "الدخول كزائر غير مفعّل في إعدادات Supabase بعد." };
    }
    return { error: mapAuthError(error?.message, error?.code, "email") };
  }

  await redirectAfterLogin(data.user.id, safeNextPath(formData.get("next")));
  return {};
}

export async function signOut() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/");
}

/**
 * دخول الاختبار للتطوير المحلي فقط (لا يعمل في الإنتاج إطلاقاً — راجع isDevLoginEnabled).
 * ينشئ حساب اختبار لكل دور ويُدخل المستخدم دون رسائل SMS.
 */
export async function devLogin(formData: FormData) {
  if (!isDevLoginEnabled()) throw new Error("Dev login is disabled");

  const role = String(formData.get("role")) as AppRole;
  if (!APP_ROLES.includes(role)) throw new Error("Invalid role");

  const admin = createAdminClient();
  const email = `dev-${role}@mimar.test`;

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: `حساب اختبار (${role})` },
  });
  if (createError && !/already|exists|registered/i.test(createError.message)) throw createError;

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (linkError || !link.properties?.hashed_token) throw linkError ?? new Error("Failed to create dev link");

  const userId = created?.user?.id ?? link.user.id;
  await admin
    .from("profiles")
    .update({ role, full_name: `حساب اختبار (${role})`, data_processing_consent_at: new Date().toISOString() })
    .eq("id", userId);

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token });
  if (error) throw error;

  redirect(homePathForRole(role));
}

/** نقطة دخول واحدة لنموذج الدخول ذي الخطوتين */
export async function authStep(prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  // زر "إعادة الإرسال" يضيف intent ثانياً؛ آخر قيمة هي الزر المضغوط
  if (formData.getAll("intent").at(-1) === "verify") return verifyOtp(prev, formData);
  return requestOtp(prev, formData);
}
