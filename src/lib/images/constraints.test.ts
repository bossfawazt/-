import { describe, expect, it } from "vitest";
import { fitWithin, isAcceptedImageType, roomImagePathPattern } from "./constraints";

describe("قيود صور الغرفة", () => {
  it("يصغّر مع الحفاظ على النسبة", () => {
    expect(fitWithin(4032, 3024, 2048)).toEqual({ width: 2048, height: 1536 });
    expect(fitWithin(800, 600, 2048)).toEqual({ width: 800, height: 600 });
  });
  it("يقبل الأنواع المسموحة فقط", () => {
    expect(isAcceptedImageType("image/webp")).toBe(true);
    expect(isAcceptedImageType("image/gif")).toBe(false);
    expect(isAcceptedImageType("image/svg+xml")).toBe(false);
  });
  it("يتحقق من مسار التخزين", () => {
    const c = "11111111-1111-4111-8111-111111111111";
    const p = "22222222-2222-4222-8222-222222222222";
    const re = roomImagePathPattern(c, p);
    expect(re.test(`${c}/${p}/33333333-3333-4333-8333-333333333333.webp`)).toBe(true);
    expect(re.test(`${p}/${c}/33333333-3333-4333-8333-333333333333.webp`)).toBe(false);
    expect(re.test(`${c}/${p}/../x.webp`)).toBe(false);
    expect(re.test(`${c}/${p}/33333333-3333-4333-8333-333333333333.svg`)).toBe(false);
  });
});
