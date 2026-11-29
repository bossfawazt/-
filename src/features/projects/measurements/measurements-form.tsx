"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { saveMeasurements } from "./actions";
import { ArMeasureButton } from "./ar-measure";
import { KitchenPlan, PLAN_LEGEND } from "./kitchen-plan";
import {
  KITCHEN_SHAPES,
  POINT_KINDS,
  POINT_LABELS,
  SHAPE_LABELS,
  SHAPE_WALLS,
  type KitchenShape,
  type PointKind,
  type Wall,
} from "./schema";

type PointRow = { wall: Wall; offset_cm: string; width_cm: string; note: string };
export type MeasurementsFormValues = {
  kitchen_shape: KitchenShape;
  wall_a_cm: string;
  wall_b_cm: string;
  wall_c_cm: string;
  ceiling_height_cm: string;
  window_sill_height_cm: string;
  notes: string;
} & Record<PointKind, PointRow[]>;

const WALL_LABELS: Record<Wall, string> = { a: "الجدار أ", b: "الجدار ب", c: "الجدار ج" };

const num = (s: string) => {
  const n = Number(s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[٫,]/, "."));
  return s.trim() !== "" && Number.isFinite(n) ? n : undefined;
};

export function MeasurementsForm({ projectId, initial }: { projectId: string; initial: MeasurementsFormValues }) {
  const [v, setV] = useState<MeasurementsFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [activeWall, setActiveWall] = useState<Wall | null>(null);
  const [pending, startTransition] = useTransition();
  const walls = SHAPE_WALLS[v.kitchen_shape];

  const set = <K extends keyof MeasurementsFormValues>(key: K, value: MeasurementsFormValues[K]) =>
    setV((prev) => ({ ...prev, [key]: value }));

  const setPoint = (kind: PointKind, i: number, patch: Partial<PointRow>) =>
    set(kind, v[kind].map((p, j) => (j === i ? { ...p, ...patch } : p)));

  function submit(goNext: boolean) {
    setMessage(null);
    startTransition(async () => {
      const res = await saveMeasurements(projectId, v, goNext);
      if (res.ok) {
        setErrors({});
        setMessage({ kind: "ok", text: "حُفظت المقاسات." });
      } else {
        setErrors(res.fieldErrors ?? {});
        setMessage({ kind: "error", text: res.error });
      }
    });
  }

  const planWalls = { a: num(v.wall_a_cm), b: num(v.wall_b_cm), c: num(v.wall_c_cm) };
  const planPoints = Object.fromEntries(
    POINT_KINDS.map((k) => [k, v[k].map((p) => ({ wall: p.wall, offset_cm: num(p.offset_cm), width_cm: num(p.width_cm) }))]),
  );

  const field = (key: "ceiling_height_cm" | "window_sill_height_cm", label: string, hint: string) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={key}>{label}</Label>
      <div className="relative">
        <Input
          id={key}
          inputMode="decimal"
          dir="ltr"
          className="pe-12 text-end"
          value={v[key]}
          aria-invalid={errors[key] ? true : undefined}
          onChange={(e) => set(key, e.target.value)}
        />
        <span className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">سم</span>
      </div>
      {errors[key] ? <p className="text-xs text-destructive">{errors[key]}</p> : <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );

  return (
    <form
      className="flex flex-col gap-8"
      onSubmit={(e) => {
        e.preventDefault();
        submit(true);
      }}
      noValidate
    >
      <p role="note" className="flex gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
        القياسات المدخلة تقديرية، ويجب اعتماد القياس النهائي من الفني قبل التصنيع.
      </p>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-base font-semibold">شكل المطبخ</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {KITCHEN_SHAPES.map((s) => (
            <label
              key={s}
              className={cn(
                "flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-input bg-card px-2 text-center text-sm font-medium",
                "has-[:checked]:border-primary has-[:checked]:bg-[var(--green-tint)] has-[:checked]:text-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
              )}
            >
              <input
                type="radio"
                name="kitchen_shape"
                value={s}
                checked={v.kitchen_shape === s}
                onChange={() => set("kitchen_shape", s)}
                className="sr-only"
              />
              {SHAPE_LABELS[s]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-6 md:grid-cols-[1fr_1.1fr] md:items-start">
        <div className="rounded-2xl border border-border bg-card p-3 md:sticky md:top-24">
          <KitchenPlan shape={v.kitchen_shape} walls={planWalls} points={planPoints} activeWall={activeWall} />
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-muted-foreground">
            {POINT_KINDS.map((k) => (
              <li key={k} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full" style={{ background: PLAN_LEGEND[k] }} aria-hidden />
                {POINT_LABELS[k].title}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-5">
          {walls.map((w) => {
            const key = `wall_${w}_cm` as const;
            return (
              <div key={w} className="flex flex-col gap-1.5">
                <Label htmlFor={key}>طول {WALL_LABELS[w]}</Label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Input
                      id={key}
                      inputMode="decimal"
                      dir="ltr"
                      className="pe-12 text-end"
                      value={v[key]}
                      aria-invalid={errors[key] ? true : undefined}
                      onFocus={() => setActiveWall(w)}
                      onBlur={() => setActiveWall(null)}
                      onChange={(e) => set(key, e.target.value)}
                    />
                    <span className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">سم</span>
                  </div>
                  <ArMeasureButton label={WALL_LABELS[w]} onResult={(cm) => set(key, String(cm))} />
                </div>
                {errors[key] ? <p className="text-xs text-destructive">{errors[key]}</p> : null}
              </div>
            );
          })}
          {field("ceiling_height_cm", "ارتفاع السقف", "من الأرضية إلى السقف")}
          {field("window_sill_height_cm", "ارتفاع النافذة", "من الأرضية إلى أسفل النافذة (إن وجدت)")}
        </div>
      </div>

      <section className="flex flex-col gap-4">
        <div>
          <h2 className="text-base font-semibold">مواقع العناصر</h2>
          <p className="text-sm text-muted-foreground">
            المسافة من بداية الجدار بالسنتيمتر. تساعد الفني والمصنع على التخطيط، ويمكن تركها إن لم تكن متأكداً.
          </p>
        </div>
        {POINT_KINDS.map((kind) => {
          const meta = POINT_LABELS[kind];
          return (
            <div key={kind} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <span className="size-2.5 rounded-full" style={{ background: PLAN_LEGEND[kind] }} aria-hidden />
                  {meta.title}
                </h3>
                <Button
                  type="button"
                  variant="tertiary"
                  size="sm"
                  className="h-10 px-2"
                  onClick={() => set(kind, [...v[kind], { wall: walls[0], offset_cm: "", width_cm: "", note: "" }])}
                >
                  <Plus aria-hidden />
                  إضافة {meta.item}
                </Button>
              </div>
              {v[kind].length === 0 ? null : (
                <ul className="mt-3 flex flex-col gap-3">
                  {v[kind].map((p, i) => {
                    const base = `${kind}.${i}`;
                    return (
                      <li key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
                        <NativeSelect
                          aria-label={`جدار ${meta.item} ${i + 1}`}
                          value={p.wall}
                          onChange={(e) => setPoint(kind, i, { wall: e.target.value as Wall })}
                          aria-invalid={errors[`${base}.wall`] ? true : undefined}
                        >
                          {walls.map((w) => (
                            <option key={w} value={w}>
                              {WALL_LABELS[w]}
                            </option>
                          ))}
                        </NativeSelect>
                        <Input
                          aria-label={`المسافة من بداية الجدار لـ${meta.item} ${i + 1}`}
                          placeholder="المسافة (سم)"
                          inputMode="decimal"
                          dir="ltr"
                          className="text-end"
                          value={p.offset_cm}
                          aria-invalid={errors[`${base}.offset_cm`] ? true : undefined}
                          onChange={(e) => setPoint(kind, i, { offset_cm: e.target.value })}
                        />
                        {meta.hasWidth ? (
                          <Input
                            aria-label={`عرض ${meta.item} ${i + 1}`}
                            placeholder="العرض (سم)"
                            inputMode="decimal"
                            dir="ltr"
                            className="text-end"
                            value={p.width_cm}
                            onChange={(e) => setPoint(kind, i, { width_cm: e.target.value })}
                          />
                        ) : (
                          <Input
                            aria-label={`ملاحظة ${meta.item} ${i + 1}`}
                            placeholder="ملاحظة"
                            value={p.note}
                            maxLength={120}
                            onChange={(e) => setPoint(kind, i, { note: e.target.value })}
                          />
                        )}
                        <Button
                          type="button"
                          variant="icon"
                          size="icon"
                          className="h-12 w-12"
                          aria-label={`حذف ${meta.item} ${i + 1}`}
                          onClick={() => set(kind, v[kind].filter((_, j) => j !== i))}
                        >
                          <Trash2 />
                        </Button>
                        {errors[`${base}.offset_cm`] || errors[`${base}.wall`] ? (
                          <p className="col-span-full text-xs text-destructive">
                            {errors[`${base}.offset_cm`] ?? errors[`${base}.wall`]}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </section>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="notes">
          ملاحظات للفني <span className="text-xs font-normal text-muted-foreground">(اختياري)</span>
        </Label>
        <Textarea id="notes" rows={3} maxLength={2000} value={v.notes} onChange={(e) => set("notes", e.target.value)} />
      </div>

      {message ? (
        <p
          role={message.kind === "error" ? "alert" : "status"}
          className={cn(
            "rounded-lg px-4 py-3 text-sm",
            message.kind === "error" ? "bg-destructive/10 text-destructive" : "bg-[var(--green-tint)] text-primary",
          )}
        >
          {message.text}
        </p>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
        <Button type="button" variant="secondary" size="lg" className="border-border" onClick={() => submit(false)} loading={pending}>
          حفظ كمسودة
        </Button>
        <Button type="submit" size="lg" loading={pending}>
          حفظ والمتابعة
        </Button>
      </div>
    </form>
  );
}
