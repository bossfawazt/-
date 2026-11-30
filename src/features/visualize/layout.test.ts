import { describe, expect, it } from "vitest";
import { computeKitchenLayout, computeRuns, layoutBounds, moduleWidths, type KitchenSpec } from "./layout";

const base: KitchenSpec = {
  shape: "l_shape",
  wallsCm: { a: 420, b: 300 },
  ceilingCm: 290,
  style: "modern",
  cabinetColor: "#3f5a4a",
  countertop: "quartz",
  appliances: [],
  addons: [],
};

describe("تخطيط المطبخ ثلاثي الأبعاد", () => {
  it("وحدات بعرض قريب من 60 سم تملأ طول الجدار بالضبط", () => {
    const w = moduleWidths(4.2);
    expect(w).toHaveLength(7);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(4.2, 6);
  });

  it("عدد الصفوف حسب الشكل", () => {
    expect(computeRuns({ ...base, shape: "straight" })).toHaveLength(1);
    expect(computeRuns(base)).toHaveLength(2);
    expect(computeRuns({ ...base, shape: "u_shape", wallsCm: { a: 420, b: 300, c: 280 } })).toHaveLength(3);
    expect(computeRuns({ ...base, shape: "parallel" })).toHaveLength(2);
  });

  it("المطبخ لا يتجاوز أطوال الجدران المدخلة", () => {
    const b = layoutBounds(computeKitchenLayout(base));
    expect(b.max[0]).toBeLessThanOrEqual(4.2 + 0.03);
    expect(b.max[2]).toBeLessThanOrEqual(3.0 + 0.03);
    expect(b.min[0]).toBeGreaterThanOrEqual(-0.01);
    expect(b.min[2]).toBeGreaterThanOrEqual(-0.01);
  });

  it("الخزائن العلوية تحت السقف المنخفض", () => {
    const boxes = computeKitchenLayout({ ...base, ceilingCm: 220 });
    const tops = boxes.filter((x) => x.kind === "wall").map((x) => x.position[1] + x.size[1] / 2);
    expect(Math.max(...tops)).toBeLessThanOrEqual(2.2 - 0.05 + 1e-9);
  });

  it("الأجهزة تظهر فقط عند اختيارها", () => {
    const none = computeKitchenLayout(base);
    expect(none.some((b) => b.label === "فرن")).toBe(false);
    const all = computeKitchenLayout({ ...base, appliances: ["oven", "cooktop", "hood", "dishwasher", "refrigerator"] });
    for (const l of ["فرن", "موقد", "شفاط", "غسالة صحون", "ثلاجة"]) expect(all.some((b) => b.label === l)).toBe(true);
  });

  it("الجزيرة للشكل مع جزيرة أو إضافة الجزيرة، ولا مقابض للنمط المودرن", () => {
    expect(computeKitchenLayout({ ...base, shape: "island" }).some((b) => b.kind === "island")).toBe(true);
    expect(computeKitchenLayout({ ...base, addons: ["center_island"] }).some((b) => b.kind === "island")).toBe(true);
    expect(computeKitchenLayout(base).some((b) => b.kind === "handle")).toBe(false);
    expect(computeKitchenLayout({ ...base, style: "classic" }).some((b) => b.kind === "handle")).toBe(true);
  });

  it("الإضاءة الداخلية عند اختيارها", () => {
    expect(computeKitchenLayout({ ...base, addons: ["interior_lighting"] }).some((b) => b.kind === "light")).toBe(true);
  });

  it("لا أحجام سالبة أو صفرية", () => {
    const boxes = computeKitchenLayout({ ...base, shape: "u_shape", wallsCm: { a: 120, b: 70, c: 70 }, appliances: ["oven", "hood"] });
    for (const b of boxes) for (const s of b.size) expect(s).toBeGreaterThan(0);
  });
});
