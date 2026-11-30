"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { saveDesign } from "./actions";

export type CatalogItem = { id: string; name: string; description?: string | null; hex?: string | null };
export type DesignCatalog = {
  styles: CatalogItem[];
  colors: CatalogItem[];
  addons: CatalogItem[];
  cabinetMaterials: CatalogItem[];
  countertops: CatalogItem[];
  appliances: CatalogItem[];
};
export type DesignValues = {
  styleOptionId: string;
  colorOptionId: string;
  customColor: string;
  cabinetMaterialId: string;
  countertopMaterialId: string;
  applianceIds: string[];
  addonIds: string[];
  notes: string;
};

function Section({ title, hint, error, children }: { title: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-base font-semibold">{title}</legend>
      {hint ? <p className="-mt-2 text-sm text-muted-foreground">{hint}</p> : null}
      {children}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </fieldset>
  );
}

const cardClass =
  "relative flex min-h-14 cursor-pointer flex-col justify-center rounded-xl border border-input bg-card px-4 py-3 text-sm transition-colors has-[:checked]:border-primary has-[:checked]:bg-[var(--green-tint)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring";

export function DesignForm({ projectId, catalog, initial }: { projectId: string; catalog: DesignCatalog; initial: DesignValues }) {
  const [v, setV] = useState<DesignValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof DesignValues>(k: K, val: DesignValues[K]) => {
    setV((p) => ({ ...p, [k]: val }));
    // إخفاء خطأ الحقل فور تعديله
    const errKey = k === "customColor" ? "colorOptionId" : k;
    setErrors((e) => (e[errKey] ? Object.fromEntries(Object.entries(e).filter(([x]) => x !== errKey)) : e));
  };
  const toggle = (k: "applianceIds" | "addonIds", id: string) =>
    set(k, v[k].includes(id) ? v[k].filter((x) => x !== id) : [...v[k], id]);

  const single = (name: keyof DesignValues, items: CatalogItem[], withDesc = false) => (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {items.map((it) => (
        <label key={it.id} className={cardClass}>
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={v[name] === it.id}
            onChange={() => {
              set(name, it.id as never);
              if (name === "colorOptionId") set("customColor", "");
            }}
          />
          <span className="font-medium">{it.name}</span>
          {withDesc && it.description ? <span className="mt-0.5 text-xs text-muted-foreground">{it.description}</span> : null}
        </label>
      ))}
    </div>
  );

  const multi = (key: "applianceIds" | "addonIds", items: CatalogItem[]) => (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {items.map((it) => {
        const on = v[key].includes(it.id);
        return (
          <label key={it.id} className={cardClass}>
            <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(key, it.id)} />
            <span className="flex items-center justify-between gap-2 font-medium">
              {it.name}
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded border",
                  on ? "border-primary bg-primary text-primary-foreground" : "border-input",
                )}
                aria-hidden
              >
                {on ? <Check className="size-3.5" /> : null}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );

  return (
    <form
      className="flex flex-col gap-9"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setMessage(null);
        startTransition(async () => {
          const res = await saveDesign(projectId, {
            ...v,
            colorOptionId: v.colorOptionId || undefined,
            customColor: v.customColor || undefined,
            notes: v.notes || undefined,
          });
          if (res && !res.ok) {
            setErrors(res.fieldErrors ?? {});
            setMessage(res.error);
          }
        });
      }}
    >
      <Section title="نمط التصميم" error={errors.styleOptionId}>
        {single("styleOptionId", catalog.styles, true)}
      </Section>

      <Section title="لون الخزائن" error={errors.colorOptionId}>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {catalog.colors.map((c) => (
            <label key={c.id} className={cn(cardClass, "items-center gap-2 px-2 text-center")}>
              <input
                type="radio"
                name="colorOptionId"
                className="sr-only"
                checked={v.colorOptionId === c.id}
                onChange={() => {
                  set("colorOptionId", c.id);
                  set("customColor", "");
                }}
              />
              <span className="size-9 rounded-full border border-black/10 shadow-inner" style={{ background: c.hex ?? "#ccc" }} aria-hidden />
              <span className="text-xs font-medium">{c.name}</span>
            </label>
          ))}
        </div>
        <Input
          aria-label="لون مخصص"
          placeholder="أو اكتب لوناً مخصصاً (مثال: زيتي فاتح)"
          value={v.customColor}
          maxLength={60}
          onChange={(e) => {
            set("customColor", e.target.value);
            if (e.target.value) set("colorOptionId", "");
          }}
        />
      </Section>

      <Section title="خامة الخزائن" error={errors.cabinetMaterialId}>
        {single("cabinetMaterialId", catalog.cabinetMaterials, true)}
      </Section>

      <Section title="السطح" error={errors.countertopMaterialId}>
        {single("countertopMaterialId", catalog.countertops, true)}
      </Section>

      <Section title="الأجهزة" hint="اختر الأجهزة التي تريد تضمينها في التصميم.">
        {multi("applianceIds", catalog.appliances)}
      </Section>

      <Section title="الإضافات">{multi("addonIds", catalog.addons)}</Section>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="design-notes" className="text-sm font-medium">
          ملاحظات على التصميم <span className="text-xs font-normal text-muted-foreground">(اختياري)</span>
        </label>
        <Textarea id="design-notes" rows={3} maxLength={1000} value={v.notes} onChange={(e) => set("notes", e.target.value)} />
      </div>

      {message ? (
        <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {message}
        </p>
      ) : null}
      <Button type="submit" size="lg" loading={pending} className="sm:self-end">
        حفظ والمتابعة إلى التصور
      </Button>
    </form>
  );
}
