import { describe, expect, it } from "vitest";
import { measurementsSchema } from "./schema";

const base = { kitchen_shape: "l_shape", wall_a_cm: "420", wall_b_cm: "٣٠٠", ceiling_height_cm: "290" };

describe("مقاسات المطبخ", () => {
  it("يقبل الأرقام العربية والفاصلة العشرية", () => {
    const r = measurementsSchema.parse({ ...base, window_sill_height_cm: "105,5" });
    expect(r.wall_b_cm).toBe(300);
    expect(r.window_sill_height_cm).toBe(105.5);
  });
  it("يلزم جدران الشكل المختار فقط", () => {
    expect(measurementsSchema.safeParse({ kitchen_shape: "u_shape", wall_a_cm: "400", wall_b_cm: "300" }).success).toBe(false);
    expect(measurementsSchema.safeParse({ kitchen_shape: "straight", wall_a_cm: "400" }).success).toBe(true);
  });
  it("يرفض قيم غير منطقية", () => {
    expect(measurementsSchema.safeParse({ ...base, ceiling_height_cm: "90" }).success).toBe(false);
    expect(measurementsSchema.safeParse({ ...base, wall_a_cm: "abc" }).success).toBe(false);
  });
  it("يتحقق من مواقع العناصر على الجدران", () => {
    const door = { wall: "c", offset_cm: "50", width_cm: "90" };
    expect(measurementsSchema.safeParse({ ...base, doors: [door] }).success).toBe(false); // لا جدار ج في L
    const far = { wall: "a", offset_cm: "500" };
    expect(measurementsSchema.safeParse({ ...base, water_points: [far] }).success).toBe(false); // أبعد من 420
    expect(measurementsSchema.safeParse({ ...base, water_points: [{ wall: "a", offset_cm: "180" }] }).success).toBe(true);
  });
});
