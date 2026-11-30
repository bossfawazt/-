import { z } from "zod";

export const designSchema = z.object({
  styleOptionId: z.uuid("اختر نمط التصميم"),
  colorOptionId: z.uuid().optional(),
  customColor: z.string().trim().max(60).optional(),
  cabinetMaterialId: z.uuid("اختر خامة الخزائن"),
  countertopMaterialId: z.uuid("اختر نوع السطح"),
  applianceIds: z.array(z.uuid()).max(12).default([]),
  addonIds: z.array(z.uuid()).max(12).default([]),
  notes: z.string().trim().max(1000).optional(),
}).refine((d) => d.colorOptionId || (d.customColor && d.customColor.length >= 2), {
  path: ["colorOptionId"],
  message: "اختر لوناً أو اكتب لوناً مخصصاً",
});

export type DesignInput = z.input<typeof designSchema>;
