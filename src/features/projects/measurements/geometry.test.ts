import { describe, expect, it } from "vitest";
import { distanceCm } from "./geometry";

describe("حساب المسافة في الواقع المعزز", () => {
  it("يحوّل المتر إلى سنتيمتر مقرب", () => {
    expect(distanceCm({ x: 0, y: 0, z: 0 }, { x: 4.2, y: 0, z: 0 })).toBe(420);
    expect(distanceCm({ x: 1, y: 0, z: 1 }, { x: 4, y: 0, z: 5 })).toBe(500); // 3-4-5
    expect(distanceCm({ x: 0, y: 0, z: 0 }, { x: 0.0049, y: 0, z: 0 })).toBe(0);
  });
});
