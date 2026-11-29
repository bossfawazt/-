"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Ruler, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { distanceCm, type Vec3 } from "./geometry";

export type ArSupport = "checking" | "supported" | "unsupported";

/** هل يدعم المتصفح جلسة واقع معزز مع اختبار الأسطح (WebXR hit-test)؟ — Chrome على أندرويد عادةً */
export function useArSupport(): ArSupport {
  const [support, setSupport] = useState<ArSupport>("checking");
  useEffect(() => {
    let cancelled = false;
    const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
    if (!xr || !window.isSecureContext) {
      queueMicrotask(() => !cancelled && setSupport("unsupported"));
      return;
    }
    xr.isSessionSupported("immersive-ar")
      .then((ok) => !cancelled && setSupport(ok ? "supported" : "unsupported"))
      .catch(() => !cancelled && setSupport("unsupported"));
    return () => {
      cancelled = true;
    };
  }, []);
  return support;
}

function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

type Phase = "idle" | "starting" | "scanning" | "error";

/**
 * قياس طول بالواقع المعزز: نقطتان على سطح يكتشفه الهاتف (أرضية أو جدار).
 * الدقة تقديرية (عادةً ±1–3 سم حسب الإضاءة والجهاز) — والقياس النهائي للفني دائماً.
 */
export function ArMeasureButton({ label, onResult }: { label: string; onResult: (cm: number) => void }) {
  const support = useArSupport();
  const [open, setOpen] = useState(false);
  const ar = useArMeasureSession(onResult);
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="icon"
        className="h-12 w-12 shrink-0 border-border bg-card"
        onClick={() => setOpen(true)}
        aria-label={`قياس ${label} بالكاميرا`}
        title="قياس بالكاميرا"
      >
        <Ruler />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogTitle>قياس {label} بالكاميرا</DialogTitle>
          <DialogDescription className="sr-only">أداة قياس بالواقع المعزز أو إرشادات بديلة</DialogDescription>
          {support === "checking" ? (
            <p className="text-sm text-muted-foreground">جارٍ التحقق من دعم جهازك…</p>
          ) : support === "supported" ? (
            <div className="flex flex-col gap-4 text-sm leading-7">
              <ol className="list-decimal space-y-1 ps-5 text-muted-foreground">
                <li>حرّك الجوال ببطء حتى تظهر الدائرة البيضاء على الأرضية أو الجدار.</li>
                <li>ضع الدائرة عند بداية {label} واضغط على الشاشة.</li>
                <li>حرّكها إلى النهاية واضغط مرة أخرى، ثم اعتمد القياس.</li>
              </ol>
              <p className="rounded-lg bg-accent px-3 py-2 text-xs">
                القياس بالكاميرا تقديري. القياس النهائي يعتمده الفني قبل التصنيع.
              </p>
              {ar.error ? <p className="text-destructive">{ar.error}</p> : null}
              <Button
                size="lg"
                loading={ar.phase === "starting"}
                onClick={() => {
                  // طلب الجلسة يجب أن يتم مباشرة داخل ضغطة المستخدم
                  void ar.start().then((ok) => ok && setOpen(false));
                }}
              >
                تشغيل الكاميرا والقياس
              </Button>
            </div>
          ) : (
            <UnsupportedGuide />
          )}
        </DialogContent>
      </Dialog>
      {ar.overlay}
    </>
  );
}

function UnsupportedGuide() {
  if (isIos()) {
    return (
      <div className="flex flex-col gap-3 text-sm leading-7">
        <p>متصفح آيفون لا يدعم القياس بالواقع المعزز من المواقع. استخدم تطبيق «المقياس» المدمج في آيفون ثم أدخل الرقم هنا:</p>
        <ol className="list-decimal space-y-1 ps-5 text-muted-foreground">
          <li>افتح تطبيق «المقياس» (Measure) من آيفون.</li>
          <li>حرّك الجوال قليلاً حتى يتعرف على المكان.</li>
          <li>وجّه النقطة إلى بداية الجدار واضغط ＋، ثم إلى نهايته واضغط ＋.</li>
          <li>اقرأ الطول بالسنتيمتر وأدخله في الحقل.</li>
        </ol>
        <p className="text-xs text-muted-foreground">أجهزة آيفون Pro المزودة بمستشعر LiDAR أدق في القياس.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 text-sm leading-7">
      <p>القياس بالكاميرا يعمل على جوالات أندرويد الداعمة لخدمات الواقع المعزز (ARCore) عبر متصفح Chrome.</p>
      <p className="text-muted-foreground">افتح هذه الصفحة من جوال أندرويد، أو استخدم متر القياس وأدخل الرقم يدوياً بالسنتيمتر.</p>
    </div>
  );
}

/** جلسة القياس: الطبقة فوق الكاميرا تُعرض في body خارج أي نافذة منبثقة */
function useArMeasureSession(onResult: (cm: number) => void) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<(() => void) | null>(null);
  const placeRef = useRef<() => void>(() => {});
  const pointsRef = useRef<Vec3[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [points, setPoints] = useState<Vec3[]>([]);
  const [live, setLive] = useState<number | null>(null);
  const [surface, setSurface] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setMounted(true));
    return () => endRef.current?.();
  }, []);

  const result = points.length === 2 ? distanceCm(points[0], points[1]) : null;

  const start = useCallback(async (): Promise<boolean> => {
    setError(null);
    setPhase("starting");
    const overlay = overlayRef.current;
    const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
    if (!overlay || !xr) {
      setPhase("error");
      setError("جهازك لا يدعم القياس بالكاميرا.");
      return false;
    }
    let session: XRSession;
    try {
      session = await xr.requestSession("immersive-ar", {
        requiredFeatures: ["hit-test"],
        optionalFeatures: ["dom-overlay"],
        domOverlay: { root: overlay },
      });
    } catch {
      setPhase("error");
      setError("تعذر تشغيل الكاميرا بالواقع المعزز. اسمح بالكاميرا وتأكد من تحديث «خدمات Google Play للواقع المعزز».");
      return false;
    }

    try {
      const THREE = await import("three");
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(window.devicePixelRatio);
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType("local");
      await renderer.xr.setSession(session);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera();
      const reticle = new THREE.Mesh(
        new THREE.RingGeometry(0.03, 0.04, 32).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      reticle.matrixAutoUpdate = false;
      reticle.visible = false;
      scene.add(reticle);

      const markerGeo = new THREE.SphereGeometry(0.012, 16, 16);
      const markerMat = new THREE.MeshBasicMaterial({ color: 0x2f4a3e });
      const markers: InstanceType<typeof THREE.Mesh>[] = [];
      const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xffffff }));
      line.visible = false;
      scene.add(line);

      const viewerSpace = await session.requestReferenceSpace("viewer");
      const hitSource = await session.requestHitTestSource!({ space: viewerSpace });
      if (!hitSource) throw new Error("hit-test-unavailable");
      const reticlePos = new THREE.Vector3();

      const place = () => {
        if (!reticle.visible) return;
        if (pointsRef.current.length >= 2) {
          markers.splice(0).forEach((m) => scene.remove(m));
          pointsRef.current = [];
        }
        const marker = new THREE.Mesh(markerGeo, markerMat);
        marker.position.copy(reticlePos);
        scene.add(marker);
        markers.push(marker);
        pointsRef.current = [...pointsRef.current, { x: reticlePos.x, y: reticlePos.y, z: reticlePos.z }];
        setPoints(pointsRef.current);
      };
      placeRef.current = place;
      session.addEventListener("select", place);
      const stopSelect = (e: Event) => e.preventDefault(); // الأزرار في الطبقة لا تضع نقاطاً
      overlay.addEventListener("beforexrselect", stopSelect);

      let lastSurface = false;
      renderer.setAnimationLoop((_t, frame) => {
        if (!frame) return;
        const refSpace = renderer.xr.getReferenceSpace();
        const hits = refSpace ? frame.getHitTestResults(hitSource) : [];
        const pose = hits.length && refSpace ? hits[0].getPose(refSpace) : undefined;
        reticle.visible = Boolean(pose);
        if (pose) {
          reticle.matrix.fromArray(pose.transform.matrix);
          reticlePos.setFromMatrixPosition(reticle.matrix);
        }
        if (reticle.visible !== lastSurface) {
          lastSurface = reticle.visible;
          setSurface(lastSurface);
        }
        const pts = pointsRef.current;
        if (pts.length === 1 && reticle.visible) {
          lineGeo.setFromPoints([new THREE.Vector3(pts[0].x, pts[0].y, pts[0].z), reticlePos]);
          line.visible = true;
          setLive(distanceCm(pts[0], { x: reticlePos.x, y: reticlePos.y, z: reticlePos.z }));
        } else if (pts.length === 2) {
          lineGeo.setFromPoints(pts.map((p) => new THREE.Vector3(p.x, p.y, p.z)));
          line.visible = true;
        } else {
          line.visible = false;
        }
        renderer.render(scene, camera);
      });

      session.addEventListener("end", () => {
        renderer.setAnimationLoop(null);
        hitSource.cancel();
        overlay.removeEventListener("beforexrselect", stopSelect);
        renderer.dispose();
        markerGeo.dispose();
        lineGeo.dispose();
        endRef.current = null;
        pointsRef.current = [];
        setPoints([]);
        setLive(null);
        setPhase("idle");
      });
      endRef.current = () => void session.end().catch(() => {});
      setPhase("scanning");
      return true;
    } catch {
      void session.end().catch(() => {});
      setPhase("error");
      setError("جهازك لا يدعم اكتشاف الأسطح المطلوب للقياس.");
      return false;
    }
  }, []);

  const accept = () => {
    if (result === null) return;
    onResult(result);
    endRef.current?.();
  };

  const overlay = mounted
    ? createPortal(
        <div
          ref={overlayRef}
          dir="rtl"
          className={phase === "scanning" ? "fixed inset-0 z-[100] flex flex-col justify-between p-4 text-white" : "hidden"}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="rounded-2xl bg-black/60 px-4 py-3 text-sm backdrop-blur">
              {!surface
                ? "حرّك الجوال ببطء ليتعرف على السطح…"
                : points.length === 0
                  ? "اضغط على الشاشة عند بداية القياس"
                  : points.length === 1
                    ? "اضغط عند نهاية القياس"
                    : "اعتمد القياس أو اضغط لبدء قياس جديد"}
            </div>
            <button
              type="button"
              onClick={() => endRef.current?.()}
              className="grid size-11 place-items-center rounded-full bg-black/60"
              aria-label="إغلاق القياس"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="flex flex-col items-center gap-3">
            <p className="rounded-2xl bg-black/60 px-5 py-2 text-3xl font-bold" dir="ltr">
              {result ?? live ?? "--"} <span className="text-base">سم</span>
            </p>
            <div className="grid w-full grid-cols-2 gap-2">
              <button type="button" onClick={() => placeRef.current()} className="min-h-12 rounded-xl bg-white/90 font-semibold text-black">
                وضع نقطة
              </button>
              <button
                type="button"
                onClick={accept}
                disabled={result === null}
                className="min-h-12 rounded-xl bg-[#2f4a3e] font-semibold text-white disabled:opacity-50"
              >
                اعتماد {result !== null ? `${result} سم` : ""}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )
    : null;

  return { start, phase, error, overlay };
}
