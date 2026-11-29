import { describe, expect, it } from "vitest";
import { mapAuthError as map } from "./auth-errors";

describe("رسائل أخطاء الدخول", () => {
  it("حد البريد لكل ساعة", () => {
    expect(map("email rate limit exceeded", "over_email_send_rate_limit", "email")).toContain("هذه الساعة");
  });
  it("المهلة بين طلبين تذكر عدد الثواني", () => {
    expect(map("For security purposes, you can only request this after 42 seconds.", undefined, "email")).toContain("42 ثانية");
  });
  it("رمز خاطئ", () => {
    expect(map("Token has expired or is invalid", "otp_expired", "phone")).toContain("غير صحيح");
  });
  it("مزود الرسائل غير مفعّل", () => {
    expect(map("Unsupported phone provider", "phone_provider_disabled", "phone")).toContain("مزود الرسائل");
  });
});
