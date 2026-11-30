"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Box as BoxIcon, Camera, Download, Loader2, Smartphone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { deleteArSnapshot, registerArSnapshot } from "./actions";
import { CameraOverlay, openQuickLook, useDeviceAr, useWebXrPlacement } from "./ar-modes";
import { KitchenViewer } from "./kitchen-viewer";
import { computeKitchenLayout, type KitchenSpec } from "./layout";

export type SnapshotView = { id: string; url: string | null; createdAt: string };

export function VisualizeClient({
  projectId,
  customerId,
  spec,
  snapshots,
}: {
  projectId: string;
  customerId: string;
  spec: KitchenSpec;
  snapshots: SnapshotView[];
}) {
  const router = useRouter();
  const boxes = useMemo(() => computeKitchenLayout(spec), [spec]);
  const device = useDeviceAr();
  const xr = useWebXrPlacement(boxes);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [preview, setPreview] = useState<{ blob: Blob; url: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [, startTransition] = useTransition();

  async function quickLook() {
    setBusy(true);
    setMessage(null);
    try {
      await openQuickLook(boxes);
    } catch {
      setMessage({ kind: "error", text: "تعذر فتح العرض بالواقع المعزز على هذا الجهاز. جرّب «فوق الكاميرا»." });
    } finally {
      setBusy(false);
    }
  }

  function onCapture(blob: Blob) {
    setOverlayOpen(false);
    setPreview({ blob, url: URL.createObjectURL(blob) });
  }

  function closePreview() {
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
  }

  async function saveToProject() {
    if (!preview) return;
    setSaving(true);
    setMessage(null);
    const path = `${customerId}/ar/${projectId}/${crypto.randomUUID()}.jpg`;
    const { error } = await createClient()
      .storage.from("generated-designs")
      .upload(path, preview.blob, { contentType: "image/jpeg", upsert: false });
    const res = error ? { ok: false as const, error: "تعذر رفع الصورة." } : await registerArSnapshot(projectId, path);
    setSaving(false);
    if (!res.ok) return setMessage({ kind: "error", text: res.error });
    closePreview();
    setMessage({ kind: "ok", text: "حُفظت الصورة في مشروعك." });
    startTransition(() => router.refresh());
  }

  function download() {
    if (!preview) return;
    const a = document.createElement("a");
    a.href = preview.url;
    a.download = "mimar-kitchen.jpg";
    a.click();
  }

  async function remove(id: string) {
    if (!window.confirm("حذف هذه الصورة؟")) return;
    const res = await deleteArSnapshot(projectId, id);
    if (!res.ok) return setMessage({ kind: "error", text: res.error });
    startTransition(() => router.refresh());
  }

  return (
    <div className="flex flex-col gap-6">
      <KitchenViewer boxes={boxes} ceilingM={spec.ceilingCm ? spec.ceilingCm / 100 : undefined} className="aspect-[4/3] w-full sm:aspect-[16/9]" />
      <p className="text-xs text-muted-foreground">
        نموذج تقريبي مبني من مقاساتك واختياراتك لمساعدتك على التصور — ليس مخططاً تنفيذياً، والأبعاد النهائية يعتمدها الفني.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        {device.webxr ? (
          <Button size="lg" onClick={() => void xr.start()}>
            <BoxIcon aria-hidden />
            اعرضه في غرفتك (واقع معزز)
          </Button>
        ) : device.quickLook ? (
          <Button size="lg" onClick={quickLook} loading={busy}>
            <BoxIcon aria-hidden />
            اعرضه في غرفتك (واقع معزز)
          </Button>
        ) : null}
        <Button
          size="lg"
          variant={device.webxr || device.quickLook ? "secondary" : "primary"}
          className="border-border"
          disabled={device.checked && !device.camera}
          onClick={() => setOverlayOpen(true)}
        >
          <Camera aria-hidden />
          فوق الكاميرا والتقاط صورة
        </Button>
      </div>
      {device.checked && !device.webxr && !device.quickLook ? (
        <p className="flex gap-2 text-sm text-muted-foreground">
          <Smartphone className="mt-0.5 size-4 shrink-0" aria-hidden />
          الواقع المعزز الكامل متاح من الجوال: Chrome على أندرويد، أو Safari على آيفون وآيباد.
        </p>
      ) : null}
      {xr.error ? <p className="text-sm text-destructive">{xr.error}</p> : null}
      {message ? (
        <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "text-sm text-destructive" : "text-sm text-primary"}>
          {message.text}
        </p>
      ) : null}

      {snapshots.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-semibold">صورك المحفوظة</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {snapshots.map((s, i) => (
              <li key={s.id} className="relative overflow-hidden rounded-xl border border-border bg-secondary">
                {s.url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- رابط موقع مؤقت من تخزين خاص
                  <img src={s.url} alt={`صورة المطبخ المقترح ${i + 1}`} className="aspect-[3/4] w-full object-cover" />
                ) : null}
                <div className="absolute end-2 top-2 flex gap-1">
                  {s.url ? (
                    <a href={s.url} download className="grid size-10 place-items-center rounded-full bg-black/60 text-white" aria-label={`تنزيل الصورة ${i + 1}`}>
                      <Download className="size-4" />
                    </a>
                  ) : null}
                  <button type="button" onClick={() => remove(s.id)} className="grid size-10 place-items-center rounded-full bg-black/60 text-white" aria-label={`حذف الصورة ${i + 1}`}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {overlayOpen ? <CameraOverlay boxes={boxes} onClose={() => setOverlayOpen(false)} onCapture={onCapture} /> : null}
      {xr.overlay}

      {preview ? (
        <div className="fixed inset-0 z-[95] flex flex-col bg-black/90 p-4" role="dialog" aria-modal="true" aria-label="معاينة الصورة">
          {/* eslint-disable-next-line @next/next/no-img-element -- صورة محلية قبل الحفظ */}
          <img src={preview.url} alt="الصورة الملتقطة" className="mx-auto min-h-0 flex-1 rounded-xl object-contain" />
          <div className="mx-auto mt-4 grid w-full max-w-md grid-cols-3 gap-2">
            <Button variant="secondary" className="border-white/30 bg-white/10 text-white hover:bg-white/20" onClick={closePreview}>
              إعادة
            </Button>
            <Button variant="secondary" className="border-white/30 bg-white/10 text-white hover:bg-white/20" onClick={download}>
              تنزيل
            </Button>
            <Button onClick={saveToProject} disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : null}
              حفظ
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
