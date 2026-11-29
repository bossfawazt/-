import { describe, expect, it } from "vitest";
import { credentialMethods, parseAuthMethods } from "./methods";
import { emailSchema, otpSchema } from "@/lib/validation/schemas";

describe("parseAuthMethods", () => {
  it("الافتراضي الجوال", () => {
    expect(parseAuthMethods(undefined)).toEqual(["phone"]);
    expect(parseAuthMethods("")).toEqual(["phone"]);
  });
  it("يقبل البريد وحده أو مع الجوال بالترتيب", () => {
    expect(parseAuthMethods("email")).toEqual(["email"]);
    expect(parseAuthMethods(" Email , phone ")).toEqual(["email", "phone"]);
  });
  it("يقبل الزائر ويفصله عن طرق البريد والجوال", () => {
    expect(parseAuthMethods("guest,email")).toEqual(["guest", "email"]);
    expect(credentialMethods(parseAuthMethods("guest"))).toEqual([]);
    expect(credentialMethods(parseAuthMethods("guest,phone"))).toEqual(["phone"]);
  });
  it("يتجاهل القيم غير المعروفة والتكرار", () => {
    expect(parseAuthMethods("google,email,email")).toEqual(["email"]);
    expect(parseAuthMethods("google")).toEqual(["phone"]);
  });
});

describe("emailSchema / otpSchema", () => {
  it("يوحّد البريد بأحرف صغيرة", () => {
    expect(emailSchema.parse("  Fawaz@Example.COM ")).toBe("fawaz@example.com");
    expect(emailSchema.safeParse("not-an-email").success).toBe(false);
  });
  it("رمز البريد قد يصل إلى 10 أرقام", () => {
    expect(otpSchema.parse("12345678")).toBe("12345678");
    expect(otpSchema.safeParse("12345").success).toBe(false);
    expect(otpSchema.safeParse("12345678901").success).toBe(false);
  });
});
