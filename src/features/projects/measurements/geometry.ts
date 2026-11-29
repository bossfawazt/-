export type Vec3 = { x: number; y: number; z: number };

/** المسافة بين نقطتين (بالمتر في WebXR) مقربة إلى أقرب سنتيمتر */
export function distanceCm(a: Vec3, b: Vec3): number {
  const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  return Math.round(d * 100);
}
