import type { AuthMethod } from "@/lib/auth/methods";

/** تحويل أخطاء Supabase Auth إلى رسائل عربية واضحة للمستخدم */
export function mapAuthError(message: string | undefined, code: string | undefined, channel: AuthMethod): string {
  const m = `${message ?? ""} ${code ?? ""}`.toLowerCase();
  // حد الإرسال لكل ساعة على مستوى المشروع (خدمة البريد المدمجة في Supabase محدودة جداً)
  if (m.includes("over_email_send_rate_limit") || m.includes("email rate limit")) {
    return "بلغت خدمة البريد حدّ الإرسال المسموح لهذه الساعة. حاول مرة أخرى بعد ساعة.";
  }
  if (m.includes("over_sms_send_rate_limit") || m.includes("sms rate limit")) {
    return "بلغت خدمة الرسائل حدّ الإرسال المسموح لهذه الساعة. حاول مرة أخرى لاحقاً.";
  }
  // مهلة بين طلبين لنفس البريد أو الرقم
  const wait = /after (\d+) seconds?/.exec(m)?.[1];
  if (m.includes("security purposes")) {
    return wait && Number(wait) > 0
      ? `طلبت رمزاً قبل لحظات. انتظر ${wait} ثانية ثم أعد الطلب.`
      : "طلبت رمزاً قبل لحظات. انتظر قليلاً ثم أعد الطلب.";
  }
  if (m.includes("rate")) return "محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.";
  if (m.includes("expired") || m.includes("invalid")) return "رمز التحقق غير صحيح أو منتهي الصلاحية.";
  if (m.includes("not_authorized") || m.includes("not authorized")) {
    return "خدمة البريد الحالية ترسل لحسابات فريق الإدارة فقط. سيتاح الدخول بالبريد للجميع قريباً.";
  }
  if (m.includes("signup") && m.includes("disabled")) return "إنشاء الحسابات بهذه الطريقة غير متاح حالياً.";
  if (channel === "phone" && (m.includes("sms") || m.includes("provider") || m.includes("phone"))) {
    return "تعذر إرسال الرسالة. مزود الرسائل النصية غير مضبوط بعد أو الرقم غير مدعوم.";
  }
  if (channel === "email" && (m.includes("email") || m.includes("smtp") || m.includes("provider"))) {
    return "تعذر إرسال البريد. خدمة البريد غير مضبوطة بعد أو العنوان غير مدعوم.";
  }
  return "حدث خطأ غير متوقع. حاول مرة أخرى.";
}

