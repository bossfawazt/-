"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Camera, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { compressImage } from "@/lib/images/compress";
import { ROOM_IMAGE, isAcceptedImageType } from "@/lib/images/constraints";
import { createClient } from "@/lib/supabase/client";
import { deleteRoomImage, recordPhotoConsent, registerRoomImage } from "./actions";

export type RoomImageView = { id: string; url: string | null; width: number | null; height: number | null };

type Pending = { key: string; name: string; status: "working" | "error"; message?: string };

const MAX_INPUT_BYTES = 30 * 1024 * 1024; // قبل الضغط (صور الجوال الحديثة كبيرة)

export function PhotoUploader({
  projectId,
  customerId,
  images,
  consented,
}: {
  projectId: string;
  customerId: string;
  images: RoomImageView[];
  consented: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<Pending[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [isRefreshing, startTransition] = useTransition();
  const [deleting, setDeleting] = useState<string | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const working = pending.filter((p) => p.status === "working").length;
  const remaining = ROOM_IMAGE.maxCount - images.length - working;

  async function acceptConsent() {
    setError(null);
    const res = await recordPhotoConsent(projectId);
    if (!res.ok) return setError(res.error);
    startTransition(() => router.refresh());
  }

  async function uploadOne(file: File, key: string) {
    const update = (patch: Partial<Pending>) =>
      setPending((list) => list.map((p) => (p.key === key ? { ...p, ...patch } : p)));
    try {
      if (!isAcceptedImageType(file.type)) throw new Error("النوع غير مدعوم (JPG أو PNG أو WebP فقط)");
      if (file.size > MAX_INPUT_BYTES) throw new Error("الصورة كبيرة جداً");
      const img = await compressImage(file);
      if (img.blob.size > ROOM_IMAGE.maxBytes) throw new Error("الصورة كبيرة جداً بعد الضغط");

      const ext = img.type === "image/webp" ? "webp" : "jpg";
      const path = `${customerId}/${projectId}/${crypto.randomUUID()}.${ext}`;
      const supabase = createClient();
      const { error: upErr } = await supabase.storage
        .from(ROOM_IMAGE.bucket)
        .upload(path, img.blob, { contentType: img.type, upsert: false });
      if (upErr) throw new Error("تعذر رفع الصورة");

      const res = await registerRoomImage({
        projectId,
        path,
        mimeType: img.type,
        sizeBytes: img.blob.size,
        width: img.width,
        height: img.height,
      });
      if (!res.ok) throw new Error(res.error);
      setPending((list) => list.filter((p) => p.key !== key));
      startTransition(() => router.refresh());
    } catch (e) {
      update({ status: "error", message: e instanceof Error ? e.message : "تعذر رفع الصورة" });
    }
  }

  function onFiles(list: FileList | null) {
    setError(null);
    if (!list || list.length === 0) return;
    const files = Array.from(list);
    if (files.length > remaining) {
      setError(`يمكنك إضافة ${Math.max(remaining, 0)} صور فقط (الحد الأقصى ${ROOM_IMAGE.maxCount}).`);
    }
    const accepted = files.slice(0, Math.max(remaining, 0));
    const items = accepted.map((f) => ({ key: crypto.randomUUID(), name: f.name, status: "working" as const }));
    setPending((p) => [...p.filter((x) => x.status === "working"), ...items]);
    accepted.forEach((f, i) => void uploadOne(f, items[i].key));
    if (cameraRef.current) cameraRef.current.value = "";
    if (galleryRef.current) galleryRef.current.value = "";
  }

  async function remove(id: string) {
    if (!window.confirm("حذف هذه الصورة؟")) return;
    setDeleting(id);
    const res = await deleteRoomImage(projectId, id);
    setDeleting(null);
    if (!res.ok) return setError(res.error);
    startTransition(() => router.refresh());
  }

  if (!consented) {
    return (
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <p className="font-semibold">قبل رفع الصور</p>
        <label className="flex gap-3 text-sm leading-7">
          <input
            type="checkbox"
            className="mt-1.5 size-5 shrink-0 accent-[var(--green)]"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          <span>
            أوافق على تخزين صور مطبخي بشكل خاص واستخدامها لتقديم الخدمة فقط: توليد التصور، وتجهيز السعر، واطلاع الفني
            والمصنع المكلفين بطلبي. لن تُستخدم في التسويق أو تدريب النماذج دون موافقة مستقلة.
          </span>
        </label>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button onClick={acceptConsent} disabled={!consent} loading={isRefreshing} size="lg">
          موافق، متابعة
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" size="lg" onClick={() => cameraRef.current?.click()} disabled={remaining <= 0}>
          <Camera aria-hidden />
          التقاط صورة
        </Button>
        <Button
          type="button"
          size="lg"
          variant="secondary"
          className="border-border bg-card"
          onClick={() => galleryRef.current?.click()}
          disabled={remaining <= 0}
        >
          <ImagePlus aria-hidden />
          من المعرض
        </Button>
        <input
          ref={cameraRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="sr-only"
          aria-label="التقاط صورة بالكاميرا"
          onChange={(e) => onFiles(e.target.files)}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          aria-label="اختيار صور من المعرض"
          onChange={(e) => onFiles(e.target.files)}
        />
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {images.length} من {ROOM_IMAGE.maxCount} صور
        {images.length < ROOM_IMAGE.minCount ? ` — أضف ${ROOM_IMAGE.minCount - images.length} على الأقل للمتابعة` : ""}
      </p>
      {error ? (
        <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {images.map((img, i) => (
          <li key={img.id} className="relative overflow-hidden rounded-xl border border-border bg-secondary">
            {img.url ? (
              // eslint-disable-next-line @next/next/no-img-element -- رابط موقع مؤقت من تخزين خاص
              <img src={img.url} alt={`صورة المطبخ ${i + 1}`} className="aspect-[4/3] w-full object-cover" />
            ) : (
              <div className="aspect-[4/3] w-full" />
            )}
            <button
              type="button"
              onClick={() => remove(img.id)}
              disabled={deleting === img.id}
              className="absolute end-2 top-2 grid size-10 place-items-center rounded-full bg-black/60 text-white hover:bg-black/75"
              aria-label={`حذف الصورة ${i + 1}`}
            >
              {deleting === img.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
            </button>
          </li>
        ))}
        {pending.map((p) => (
          <li
            key={p.key}
            className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--input)] bg-card p-3 text-center text-xs"
          >
            {p.status === "working" ? (
              <>
                <Loader2 className="size-5 animate-spin text-primary" aria-hidden />
                <span className="text-muted-foreground">جارٍ الضغط والرفع…</span>
              </>
            ) : (
              <>
                <span className="font-medium text-destructive">{p.message}</span>
                <button
                  type="button"
                  className="text-primary underline"
                  onClick={() => setPending((l) => l.filter((x) => x.key !== p.key))}
                >
                  إخفاء
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
