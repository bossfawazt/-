import { z } from "zod";
import { toLatinDigits } from "@/lib/validation/phone";

export const KITCHEN_SHAPES = ["straight", "l_shape", "u_shape", "parallel", "island"] as const;
export type KitchenShape = (typeof KITCHEN_SHAPES)[number];
export const WALLS = ["a", "b", "c"] as const;
export type Wall = (typeof WALLS)[number];

export const SHAPE_LABELS: Record<KitchenShape, string> = {
  straight: "مستقيم",
  l_shape: "حرف L",
  u_shape: "حرف U",
  parallel: "متوازي",
  island: "مع جزيرة",
};

/** الجدران المطلوبة لكل شكل */
export const SHAPE_WALLS: Record<KitchenShape, Wall[]> = {
  straight: ["a"],
  l_shape: ["a", "b"],
  u_shape: ["a", "b", "c"],
  parallel: ["a", "b"],
  island: ["a", "b"],
};

export const POINT_KINDS = ["doors", "windows", "water_points", "electrical_points", "gas_points"] as const;
export type PointKind = (typeof POINT_KINDS)[number];
export const POINT_LABELS: Record<PointKind, { title: string; item: string; hasWidth: boolean }> = {
  doors: { title: "الأبواب", item: "باب", hasWidth: true },
  windows: { title: "النوافذ", item: "نافذة", hasWidth: true },
  water_points: { title: "الماء والصرف", item: "نقطة ماء", hasWidth: false },
  electrical_points: { title: "الكهرباء", item: "نقطة كهرباء", hasWidth: false },
  gas_points: { title: "الغاز", item: "نقطة غاز", hasWidth: false },
};

/** رقم بالسنتيمتر: يقبل الأرقام العربية والفاصلة العشرية، والفارغ = غير محدد */
const cm = (min: number, max: number, label: string) =>
  z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => {
      if (v === undefined || v === null) return undefined;
      const s = toLatinDigits(String(v)).replace("٫", ".").replace(",", ".").trim();
      return s === "" ? undefined : Number(s);
    })
    .pipe(
      z
        .number({ error: `${label}: أدخل رقماً` })
        .min(min, `${label}: الحد الأدنى ${min} سم`)
        .max(max, `${label}: الحد الأقصى ${max} سم`)
        .optional(),
    );

export const pointSchema = z.object({
  wall: z.enum(WALLS),
  offset_cm: cm(0, 3000, "المسافة من بداية الجدار"),
  width_cm: cm(10, 1000, "العرض"),
  note: z.string().trim().max(120).optional(),
});
export type MeasurementPoint = z.infer<typeof pointSchema>;

export const measurementsSchema = z
  .object({
    kitchen_shape: z.enum(KITCHEN_SHAPES),
    wall_a_cm: cm(30, 3000, "الجدار أ"),
    wall_b_cm: cm(30, 3000, "الجدار ب"),
    wall_c_cm: cm(30, 3000, "الجدار ج"),
    ceiling_height_cm: cm(150, 800, "ارتفاع السقف"),
    window_sill_height_cm: cm(0, 400, "ارتفاع النافذة"),
    doors: z.array(pointSchema).max(6).default([]),
    windows: z.array(pointSchema).max(6).default([]),
    water_points: z.array(pointSchema).max(6).default([]),
    electrical_points: z.array(pointSchema).max(12).default([]),
    gas_points: z.array(pointSchema).max(4).default([]),
    notes: z.string().trim().max(2000).optional(),
  })
  .superRefine((m, ctx) => {
    for (const wall of SHAPE_WALLS[m.kitchen_shape]) {
      const key = `wall_${wall}_cm` as const;
      if (m[key] === undefined) {
        ctx.addIssue({ code: "custom", path: [key], message: "هذا الجدار مطلوب لشكل المطبخ المختار" });
      }
    }
    for (const kind of POINT_KINDS) {
      m[kind].forEach((p, i) => {
        if (!SHAPE_WALLS[m.kitchen_shape].includes(p.wall)) {
          ctx.addIssue({ code: "custom", path: [kind, i, "wall"], message: "الجدار غير موجود في هذا الشكل" });
        }
        const len = m[`wall_${p.wall}_cm` as const];
        if (len !== undefined && p.offset_cm !== undefined && p.offset_cm > len) {
          ctx.addIssue({ code: "custom", path: [kind, i, "offset_cm"], message: "المسافة أكبر من طول الجدار" });
        }
      });
    }
  });

export type MeasurementsInput = z.input<typeof measurementsSchema>;
export type Measurements = z.output<typeof measurementsSchema>;
