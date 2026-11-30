/**
 * تحويل المقاسات والاختيارات إلى قطع مطبخ (صناديق) بالمتر.
 * نموذج تقريبي للتصور فقط — ليس مخططاً تنفيذياً.
 *
 * الإحداثيات: x على طول الجدار أ، y للأعلى، z من الجدار أ نحو داخل الغرفة.
 */
export type KitchenShape = "straight" | "l_shape" | "u_shape" | "parallel" | "island";
export type StyleKey = "modern" | "classic" | "neo_classic" | "minimal" | "luxury";
export type CountertopKey = "quartz" | "marble" | "granite" | "porcelain";

export type KitchenSpec = {
  shape: KitchenShape;
  wallsCm: { a?: number; b?: number; c?: number };
  ceilingCm?: number;
  style: StyleKey;
  cabinetColor: string;
  countertop: CountertopKey;
  appliances: string[]; // مفاتيح: oven, cooktop, hood, dishwasher, refrigerator, microwave
  addons: string[]; // مفاتيح: center_island, interior_lighting, ...
};

export type BoxKind =
  | "plinth"
  | "base"
  | "wall"
  | "tall"
  | "counter"
  | "island"
  | "handle"
  | "appliance"
  | "sink"
  | "light"
  | "floor";

export type Box = {
  kind: BoxKind;
  label?: string;
  /** مركز الصندوق */
  position: [number, number, number];
  /** العرض (x) والارتفاع (y) والعمق (z) */
  size: [number, number, number];
  color: string;
  metalness?: number;
  roughness?: number;
  emissive?: boolean;
};

export const DIM = {
  baseDepth: 0.6,
  plinth: 0.1,
  baseTop: 0.86,
  counterThickness: 0.04,
  wallDepth: 0.35,
  wallBottom: 1.45,
  wallHeight: 0.7,
  tallHeight: 2.15,
  module: 0.6,
  gap: 0.004,
  corridor: 1.2,
} as const;

const COUNTER_COLORS: Record<CountertopKey, string> = {
  quartz: "#ece7df",
  marble: "#f3f0eb",
  granite: "#5f5b57",
  porcelain: "#e6e2dc",
};

const HANDLE: Record<StyleKey, string | null> = {
  modern: null,
  minimal: null,
  classic: "#9c7a52",
  neo_classic: "#9c7a52",
  luxury: "#b89157",
};

function shade(hex: string, amount: number): string {
  const h = hex.replace("#", "");
  const ch = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const t = amount < 0 ? 0 : 255;
  const p = Math.abs(amount);
  return `#${ch.map((c) => Math.round(c + (t - c) * p).toString(16).padStart(2, "0")).join("")}`;
}

const cm = (v: number | undefined, fallback: number) => Math.max((v && v > 0 ? v : fallback) / 100, 0.6);

type Run = {
  name: "a" | "b" | "c";
  /** نقطة البداية (يسار الصف عند النظر إليه) */
  origin: [number, number];
  /** اتجاه الصف على الأرض */
  dir: [number, number];
  /** اتجاه داخل الغرفة (عمودي على الصف) */
  inward: [number, number];
  length: number;
  hasWall: boolean;
};

/** صفوف الخزائن حسب شكل المطبخ */
export function computeRuns(spec: KitchenSpec): Run[] {
  const a = cm(spec.wallsCm.a, 360);
  const b = cm(spec.wallsCm.b, 300);
  const c = cm(spec.wallsCm.c, 300);
  const d = DIM.baseDepth;
  const runs: Run[] = [{ name: "a", origin: [0, 0], dir: [1, 0], inward: [0, 1], length: a, hasWall: true }];
  if (spec.shape === "l_shape" || spec.shape === "u_shape" || spec.shape === "island") {
    // الجدار ب على اليمين، يبدأ بعد عمق الزاوية
    runs.push({ name: "b", origin: [a, d], dir: [0, 1], inward: [-1, 0], length: Math.max(b - d, 0.6), hasWall: true });
  }
  if (spec.shape === "u_shape") {
    runs.push({ name: "c", origin: [0, c], dir: [0, -1], inward: [1, 0], length: Math.max(c - d, 0.6), hasWall: true });
  }
  if (spec.shape === "parallel") {
    const back = d * 2 + DIM.corridor;
    runs.push({ name: "b", origin: [Math.min(b, a), back], dir: [-1, 0], inward: [0, -1], length: Math.min(b, a), hasWall: true });
  }
  return runs;
}

export function moduleWidths(length: number): number[] {
  const n = Math.max(1, Math.round(length / DIM.module));
  return Array.from({ length: n }, () => length / n);
}

/** نقطة على الصف: المسافة على طوله ثم العمق نحو الداخل */
function at(run: Run, along: number, depth: number): [number, number] {
  return [run.origin[0] + run.dir[0] * along + run.inward[0] * depth, run.origin[1] + run.dir[1] * along + run.inward[1] * depth];
}

/** أبعاد صندوق على الأرض بحسب اتجاه الصف */
function footprint(run: Run, width: number, depth: number): [number, number] {
  return run.dir[0] !== 0 ? [width, depth] : [depth, width];
}

export function computeKitchenLayout(spec: KitchenSpec): Box[] {
  const boxes: Box[] = [];
  const color = spec.cabinetColor;
  const plinthColor = shade(color, -0.35);
  const counterColor = COUNTER_COLORS[spec.countertop] ?? COUNTER_COLORS.quartz;
  const handle = HANDLE[spec.style];
  const ceiling = Math.min(Math.max((spec.ceilingCm ?? 280) / 100, 2.2), 4);
  const wallTop = Math.min(DIM.wallBottom + DIM.wallHeight, ceiling - 0.05);
  const has = (k: string) => spec.appliances.includes(k);
  const runs = computeRuns(spec);
  const runA = runs[0];
  const modulesA = moduleWidths(runA.length);

  // مواقع الأجهزة على الصف أ (بأرقام الوحدات)
  const tallIndex = has("refrigerator") || modulesA.length >= 5 ? 0 : -1;
  const sinkIndex = Math.min(Math.max(1, Math.floor(modulesA.length / 2) - 1), modulesA.length - 1);
  const ovenIndex = modulesA.length >= 4 ? modulesA.length - 2 : -1;
  const dishIndex = has("dishwasher") && sinkIndex + 1 < modulesA.length && sinkIndex + 1 !== ovenIndex ? sinkIndex + 1 : -1;

  for (const run of runs) {
    const widths = run === runA ? modulesA : moduleWidths(run.length);
    let along = 0;
    widths.forEach((w, i) => {
      const center = at(run, along + w / 2, DIM.baseDepth / 2);
      const [fx, fz] = footprint(run, w - DIM.gap, DIM.baseDepth);
      const isTall = run === runA && i === tallIndex;
      if (isTall) {
        const fridge = has("refrigerator");
        boxes.push({
          kind: "tall",
          label: fridge ? "ثلاجة" : "وحدة عمود",
          position: [center[0], DIM.plinth + DIM.tallHeight / 2, center[1]],
          size: [fx, DIM.tallHeight, fz],
          color: fridge ? "#c9ccd0" : color,
          metalness: fridge ? 0.6 : 0,
          roughness: fridge ? 0.35 : 0.6,
        });
      } else {
        boxes.push({
          kind: "plinth",
          position: [center[0], DIM.plinth / 2, center[1]],
          size: withY(footprint(run, w, DIM.baseDepth - 0.06), DIM.plinth),
          color: plinthColor,
        });
        const isOven = run === runA && i === ovenIndex && has("oven");
        const isDish = run === runA && i === dishIndex;
        boxes.push({
          kind: isOven || isDish ? "appliance" : "base",
          label: isOven ? "فرن" : isDish ? "غسالة صحون" : undefined,
          position: [center[0], DIM.plinth + (DIM.baseTop - DIM.plinth) / 2, center[1]],
          size: withY([fx, fz], DIM.baseTop - DIM.plinth - DIM.gap),
          color: isOven ? "#2b2a28" : isDish ? shade(color, -0.08) : color,
          metalness: isOven ? 0.4 : 0,
          roughness: isOven ? 0.3 : 0.6,
        });
        if (handle && !isOven) {
          const hp = at(run, along + w / 2, DIM.baseDepth + 0.01);
          boxes.push({
            kind: "handle",
            position: [hp[0], DIM.baseTop - 0.07, hp[1]],
            size: withY(footprint(run, Math.min(0.18, w * 0.5), 0.015), 0.015),
            color: handle,
            metalness: 0.8,
            roughness: 0.3,
          });
        }
      }

      // الخزائن العلوية (لا فوق العمود ولا فوق الموقد إن وُجد شفاط)
      const overCooktop = run === runA && i === ovenIndex && (has("hood") || has("cooktop"));
      if (run.hasWall && !isTall && !overCooktop) {
        const wc = at(run, along + w / 2, DIM.wallDepth / 2);
        boxes.push({
          kind: "wall",
          position: [wc[0], (DIM.wallBottom + wallTop) / 2, wc[1]],
          size: withY(footprint(run, w - DIM.gap, DIM.wallDepth), wallTop - DIM.wallBottom),
          color: shade(color, 0.04),
        });
        if (spec.addons.includes("interior_lighting")) {
          boxes.push({
            kind: "light",
            position: [wc[0], DIM.wallBottom - 0.006, wc[1]],
            size: withY(footprint(run, w * 0.85, 0.03), 0.01),
            color: "#fff2d6",
            emissive: true,
          });
        }
      }
      if (overCooktop && has("hood")) {
        const hc = at(run, along + w / 2, 0.25);
        boxes.push({
          kind: "appliance",
          label: "شفاط",
          position: [hc[0], DIM.wallBottom + 0.25, hc[1]],
          size: withY(footprint(run, Math.min(w, 0.9), 0.5), 0.25),
          color: spec.style === "luxury" ? "#bfa273" : "#b9bcbf",
          metalness: 0.6,
          roughness: 0.35,
        });
      }
      if (run === runA && i === ovenIndex && has("cooktop")) {
        const cc = at(run, along + w / 2, DIM.baseDepth / 2);
        boxes.push({
          kind: "appliance",
          label: "موقد",
          position: [cc[0], DIM.baseTop + DIM.counterThickness + 0.004, cc[1]],
          size: withY(footprint(run, w * 0.85, 0.5), 0.008),
          color: "#1d1c1b",
          roughness: 0.2,
        });
      }
      if (run === runA && i === sinkIndex) {
        const sc = at(run, along + w / 2, DIM.baseDepth / 2);
        boxes.push({
          kind: "sink",
          label: "مغسلة",
          position: [sc[0], DIM.baseTop + DIM.counterThickness + 0.003, sc[1]],
          size: withY(footprint(run, w * 0.75, 0.42), 0.006),
          color: "#9aa0a6",
          metalness: 0.7,
          roughness: 0.3,
        });
      }
      along += w;
    });

    // سطح العمل على طول الصف (باستثناء العمود)
    const startSkip = run === runA && tallIndex === 0 ? modulesA[0] : 0;
    const len = run.length - startSkip;
    const ctr = at(run, startSkip + len / 2, (DIM.baseDepth + 0.02) / 2);
    boxes.push({
      kind: "counter",
      position: [ctr[0], DIM.baseTop + DIM.counterThickness / 2, ctr[1]],
      size: withY(footprint(run, len, DIM.baseDepth + 0.02), DIM.counterThickness),
      color: counterColor,
      roughness: spec.countertop === "granite" ? 0.5 : 0.25,
    });
  }

  // الجزيرة
  if (spec.shape === "island" || (spec.addons.includes("center_island") && spec.shape !== "parallel")) {
    const a = runA.length;
    const w = Math.min(Math.max(a * 0.45, 1.2), 2.4);
    const z = DIM.baseDepth + 1.0 + 0.45;
    boxes.push({ kind: "plinth", position: [a / 2, DIM.plinth / 2, z], size: [w - 0.06, DIM.plinth, 0.84], color: plinthColor });
    boxes.push({
      kind: "island",
      label: "جزيرة",
      position: [a / 2, DIM.plinth + (DIM.baseTop - DIM.plinth) / 2, z],
      size: [w, DIM.baseTop - DIM.plinth, 0.9],
      color: shade(color, -0.04),
    });
    boxes.push({
      kind: "counter",
      position: [a / 2, DIM.baseTop + DIM.counterThickness / 2, z],
      size: [w + 0.04, DIM.counterThickness, 0.96],
      color: counterColor,
      roughness: 0.25,
    });
  }

  return boxes;
}

function withY([x, z]: [number, number], y: number): [number, number, number] {
  return [x, y, z];
}

/** حدود النموذج على الأرض (للتوسيط والحجم في الواقع المعزز) */
export function layoutBounds(boxes: Box[]) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const b of boxes) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], b.position[i] - b.size[i] / 2);
      max[i] = Math.max(max[i], b.position[i] + b.size[i] / 2);
    }
  }
  return { min, max, size: max.map((v, i) => v - min[i]), center: max.map((v, i) => (v + min[i]) / 2) };
}

export const STYLE_KEYS: StyleKey[] = ["modern", "classic", "neo_classic", "minimal", "luxury"];
export const COUNTERTOP_KEYS: CountertopKey[] = ["quartz", "marble", "granite", "porcelain"];
