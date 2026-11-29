/**
 * طرق الدخول المفعّلة — تُضبط من متغير البيئة NEXT_PUBLIC_AUTH_METHODS دون تعديل الكود:
 *   "phone"        رقم الجوال فقط (الافتراضي)
 *   "email"        البريد الإلكتروني فقط
 *   "phone,email"  الطريقتان، والأولى هي المعروضة أولاً
 *   "guest"        الدخول كزائر دون بريد أو جوال (مرحلة التجربة)، ويمكن جمعه مع غيره: "guest,email"
 */
export type AuthMethod = "phone" | "email" | "guest";

/** الطرق التي تحتاج إدخال بريد أو جوال ثم رمز/رابط */
export type CredentialMethod = Exclude<AuthMethod, "guest">;

export function parseAuthMethods(raw: string | undefined): AuthMethod[] {
  const methods = (raw ?? "phone")
    .split(",")
    .map((m) => m.trim().toLowerCase())
    .filter((m): m is AuthMethod => m === "phone" || m === "email" || m === "guest");
  const unique = [...new Set(methods)];
  return unique.length > 0 ? unique : ["phone"];
}

export function getAuthMethods(): AuthMethod[] {
  return parseAuthMethods(process.env.NEXT_PUBLIC_AUTH_METHODS);
}

export function credentialMethods(methods: AuthMethod[]): CredentialMethod[] {
  return methods.filter((m): m is CredentialMethod => m !== "guest");
}
