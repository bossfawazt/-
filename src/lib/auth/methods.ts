/**
 * طرق الدخول المفعّلة — تُضبط من متغير البيئة NEXT_PUBLIC_AUTH_METHODS دون تعديل الكود:
 *   "phone"        رقم الجوال فقط (الافتراضي)
 *   "email"        البريد الإلكتروني فقط
 *   "phone,email"  الطريقتان، والأولى هي المعروضة أولاً
 */
export type AuthMethod = "phone" | "email";

export function parseAuthMethods(raw: string | undefined): AuthMethod[] {
  const methods = (raw ?? "phone")
    .split(",")
    .map((m) => m.trim().toLowerCase())
    .filter((m): m is AuthMethod => m === "phone" || m === "email");
  const unique = [...new Set(methods)];
  return unique.length > 0 ? unique : ["phone"];
}

export function getAuthMethods(): AuthMethod[] {
  return parseAuthMethods(process.env.NEXT_PUBLIC_AUTH_METHODS);
}
