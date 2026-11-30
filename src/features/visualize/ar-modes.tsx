"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, RotateCcw, RotateCw, X } from "lucide-react";
import type { Box } from "./layout";

type XRNavigator = Navigator & { xr?: XRSystem };

export type DeviceAr = { checked: boolean; webxr: boolean; quickLook: boolean; camera: boolean };

/** قدرات الجهاز: WebXR (أندرويد)، AR Quick Look (آيفون/آيباد)، الكاميرا (للجميع) */
export function useDeviceAr(): DeviceAr {
  const [state, setState] = useState<DeviceAr>({ checked: false, webxr: false, quickLook: false, camera: false });
  useEffect(() => {
    let cancelled = false;
    const quickLook = (() => {
      try {
        return document.createElement("a").relList.supports("ar");
      } catch {
        return false;
      }
    })();
    const camera = Boolean(navigator.mediaDevices?.getUserMedia) && window.isSecureContext;
    const xr = (navigator as XRNavigator).xr;
    const done = (webxr: boolean) => !cancelled && setState({ checked: true, webxr, quickLook, camera });
    if (xr && window.isSecureContext) xr.isSessionSupported("immersive-ar").then(done).catch(() => done(false));
    else queueMicrotask(() => done(false));
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}

async function loadKitchen(boxes: Box[]) {
  const THREE = await import("three");
  const { buildKitchenGroup } = await import("./build-scene");
  return { THREE, group: buildKitchenGroup(THREE, boxes) };
}

/* -------------------------------------------------------------------------- */
/* آيفون: AR Quick Look بملف USDZ يُنشأ في المتصفح                              */
/* -------------------------------------------------------------------------- */
export async function openQuickLook(boxes: Box[]): Promise<void> {
  const { group } = await loadKitchen(boxes);
  const { USDZExporter } = await import("three/examples/jsm/exporters/USDZExporter.js");
  const data = await new USDZExporter().parseAsync(group);
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type: "model/vnd.usdz+zip" }));
  const a = document.createElement("a");
  a.rel = "ar";
  a.href = url;
  a.appendChild(document.createElement("img")); // Safari يتطلب صورة داخل الرابط
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 60_000);
}

/* -------------------------------------------------------------------------- */
/* أندرويد: واقع معزز حقيقي — المطبخ بمقاسه الحقيقي ثابت على الأرضية             */
/* -------------------------------------------------------------------------- */
export function useWebXrPlacement(boxes: Box[]) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<(() => void) | null>(null);
  const rotateRef = useRef<(deg: number) => void>(() => {});
  const [active, setActive] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [surface, setSurface] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setMounted(true));
    return () => endRef.current?.();
  }, []);

  const start = useCallback(async () => {
    setError(null);
    const xr = (navigator as XRNavigator).xr;
    const overlay = overlayRef.current;
    if (!xr || !overlay) return;
    let session: XRSession;
    try {
      // يجب طلب الجلسة مباشرة داخل ضغطة المستخدم
      session = await xr.requestSession("immersive-ar", {
        requiredFeatures: ["hit-test"],
        optionalFeatures: ["dom-overlay", "light-estimation"],
        domOverlay: { root: overlay },
      });
    } catch {
      setError("تعذر تشغيل الواقع المعزز. اسمح بالكاميرا وحدّث «خدمات Google Play للواقع المعزز».");
      return;
    }
    try {
      const { THREE, group } = await loadKitchen(boxes);
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(window.devicePixelRatio);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType("local");
      await renderer.xr.setSession(session);

      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0xbbbbbb, 2.2));
      const dir = new THREE.DirectionalLight(0xffffff, 1.2);
      dir.position.set(1, 3, 2);
      scene.add(dir);
      const camera = new THREE.PerspectiveCamera();

      const reticle = new THREE.Mesh(
        new THREE.RingGeometry(0.12, 0.15, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      reticle.matrixAutoUpdate = false;
      reticle.visible = false;
      scene.add(reticle);
      group.visible = false;
      scene.add(group);

      const viewer = await session.requestReferenceSpace("viewer");
      const hitSource = await session.requestHitTestSource!({ space: viewer });
      if (!hitSource) throw new Error("no-hit-test");
      const pos = new THREE.Vector3();

      const place = () => {
        if (!reticle.visible) return;
        group.position.copy(pos);
        group.visible = true;
        setPlaced(true);
      };
      session.addEventListener("select", place);
      const stopSelect = (e: Event) => e.preventDefault();
      overlay.addEventListener("beforexrselect", stopSelect);
      rotateRef.current = (deg) => {
        group.rotation.y += (deg * Math.PI) / 180;
      };

      let last = false;
      renderer.setAnimationLoop((_t, frame) => {
        if (!frame) return;
        const ref = renderer.xr.getReferenceSpace();
        const hit = ref ? frame.getHitTestResults(hitSource)[0] : undefined;
        const pose = hit && ref ? hit.getPose(ref) : undefined;
        reticle.visible = Boolean(pose);
        if (pose) {
          reticle.matrix.fromArray(pose.transform.matrix);
          pos.setFromMatrixPosition(reticle.matrix);
        }
        if (reticle.visible !== last) {
          last = reticle.visible;
          setSurface(last);
        }
        renderer.render(scene, camera);
      });

      session.addEventListener("end", () => {
        renderer.setAnimationLoop(null);
        hitSource.cancel();
        overlay.removeEventListener("beforexrselect", stopSelect);
        renderer.dispose();
        endRef.current = null;
        setActive(false);
        setPlaced(false);
      });
      endRef.current = () => void session.end().catch(() => {});
      setActive(true);
    } catch {
      void session.end().catch(() => {});
      setError("جهازك لا يدعم اكتشاف الأرضية المطلوب للواقع المعزز.");
    }
  }, [boxes]);

  const overlay = mounted
    ? createPortal(
        <div ref={overlayRef} dir="rtl" className={active ? "fixed inset-0 z-[100] flex flex-col justify-between p-4 text-white" : "hidden"}>
          <div className="flex items-start justify-between gap-3">
            <p className="rounded-2xl bg-black/60 px-4 py-3 text-sm">
              {!surface
                ? "وجّه الكاميرا إلى الأرضية وحرّك الجوال ببطء…"
                : placed
                  ? "دُر حول المطبخ لتراه. اضغط على الأرضية لنقله. لالتقاط صورة استخدم لقطة شاشة الجوال."
                  : "اضغط على الشاشة لوضع المطبخ بمقاسه الحقيقي"}
            </p>
            <button type="button" onClick={() => endRef.current?.()} className="grid size-11 shrink-0 place-items-center rounded-full bg-black/60" aria-label="إغلاق">
              <X className="size-5" />
            </button>
          </div>
          {placed ? (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => rotateRef.current(-15)} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white/90 font-semibold text-black">
                <RotateCw className="size-5" /> تدوير
              </button>
              <button type="button" onClick={() => rotateRef.current(15)} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white/90 font-semibold text-black">
                <RotateCcw className="size-5" /> تدوير
              </button>
            </div>
          ) : null}
        </div>,
        document.body,
      )
    : null;

  return { start, error, overlay };
}

/* -------------------------------------------------------------------------- */
/* لكل الأجهزة: المطبخ فوق بث الكاميرا المباشر + التقاط صورة                      */
/* -------------------------------------------------------------------------- */
export function CameraOverlay({ boxes, onClose, onCapture }: { boxes: Box[]; onClose: () => void; onCapture: (blob: Blob) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const captureRef = useRef<(() => Promise<Blob | null>) | null>(null);
  const ctrl = useRef({ x: 0, y: 0, scale: 1, rot: -0.5 });
  const applyRef = useRef<() => void>(() => {});
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [rotation, setRotation] = useState(-30);
  const [scale, setScale] = useState(100);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cleanup = () => {};
    let disposed = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (disposed) return stream.getTracks().forEach((t) => t.stop());
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play().catch(() => {});

        const { THREE, group } = await loadKitchen(boxes);
        const host = hostRef.current!;
        const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        host.appendChild(renderer.domElement);
        Object.assign(renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none" });

        const scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc6b8, 2));
        const sun = new THREE.DirectionalLight(0xffffff, 1.3);
        sun.position.set(2, 4, 3);
        scene.add(sun);
        const holder = new THREE.Group();
        holder.add(group);
        scene.add(holder);
        const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 60);
        camera.position.set(0, 1.55, 4.6);
        camera.lookAt(0, 0.8, 0);

        const apply = () => {
          const c = ctrl.current;
          holder.position.set(c.x, c.y, 0);
          holder.scale.setScalar(c.scale);
          holder.rotation.y = c.rot;
        };
        applyRef.current = apply;
        apply();

        const resize = () => {
          const w = host.clientWidth;
          const h = host.clientHeight;
          renderer.setSize(w, h, false);
          camera.aspect = w / Math.max(h, 1);
          camera.updateProjectionMatrix();
        };
        resize();
        // حجم بداية يملأ نحو 80% من عرض الشاشة (مهم للجوال بالوضع الطولي)
        {
          const modelSize = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
          const visibleH = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.length();
          const visibleW = visibleH * camera.aspect;
          const fit = Math.min(1, (0.8 * visibleW) / Math.max(modelSize.x, modelSize.z, 0.5));
          ctrl.current.scale = fit;
          setScale(Math.round(fit * 100));
          apply();
        }
        const ro = new ResizeObserver(resize);
        ro.observe(host);
        renderer.setAnimationLoop(() => renderer.render(scene, camera));

        // سحب بإصبع واحد لتحريك المطبخ، وإصبعين للتكبير
        const pointers = new Map<number, { x: number; y: number }>();
        let pinch = 0;
        const el = renderer.domElement;
        const down = (e: PointerEvent) => {
          el.setPointerCapture(e.pointerId);
          pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.size === 2) {
            const [p, q] = [...pointers.values()];
            pinch = Math.hypot(p.x - q.x, p.y - q.y);
          }
        };
        const move = (e: PointerEvent) => {
          const prev = pointers.get(e.pointerId);
          if (!prev) return;
          pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.size === 1) {
            const k = 4 / host.clientWidth;
            ctrl.current.x += (e.clientX - prev.x) * k;
            ctrl.current.y -= (e.clientY - prev.y) * k;
          } else if (pointers.size === 2) {
            const [p, q] = [...pointers.values()];
            const dist = Math.hypot(p.x - q.x, p.y - q.y);
            if (pinch > 0) {
              ctrl.current.scale = Math.min(Math.max(ctrl.current.scale * (dist / pinch), 0.3), 3);
              setScale(Math.round(ctrl.current.scale * 100));
            }
            pinch = dist;
          }
          apply();
        };
        const up = (e: PointerEvent) => {
          pointers.delete(e.pointerId);
          pinch = 0;
        };
        el.addEventListener("pointerdown", down);
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);

        // دمج إطار الفيديو مع النموذج في صورة واحدة
        captureRef.current = async () => {
          const out = document.createElement("canvas");
          out.width = el.width;
          out.height = el.height;
          const ctx = out.getContext("2d");
          if (!ctx) return null;
          const vw = video.videoWidth || out.width;
          const vh = video.videoHeight || out.height;
          const s = Math.max(out.width / vw, out.height / vh); // object-cover
          ctx.drawImage(video, (out.width - vw * s) / 2, (out.height - vh * s) / 2, vw * s, vh * s);
          renderer.render(scene, camera);
          ctx.drawImage(el, 0, 0);
          return new Promise((resolve) => out.toBlob(resolve, "image/jpeg", 0.9));
        };
        setReady(true);

        cleanup = () => {
          ro.disconnect();
          renderer.setAnimationLoop(null);
          renderer.dispose();
          el.remove();
        };
      } catch {
        setError("تعذر تشغيل الكاميرا. اسمح للموقع باستخدام الكاميرا ثم أعد المحاولة.");
      }
    })();
    return () => {
      disposed = true;
      cleanup();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [boxes]);

  return createPortal(
    <div className="fixed inset-0 z-[90] bg-black" dir="rtl" role="dialog" aria-modal="true" aria-label="المطبخ فوق الكاميرا">
      <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
      <div ref={hostRef} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4 text-white">
        <p className="pointer-events-auto rounded-2xl bg-black/60 px-4 py-3 text-sm">
          {error ?? "اسحب المطبخ بإصبعك لمطابقته مع مكانه، وكبّره بإصبعين. ثم التقط صورة."}
        </p>
        <button type="button" onClick={onClose} className="pointer-events-auto grid size-11 shrink-0 place-items-center rounded-full bg-black/60" aria-label="إغلاق">
          <X className="size-5" />
        </button>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 bg-gradient-to-t from-black/70 to-transparent p-4 pt-10 text-white">
        <label className="flex items-center gap-3 text-sm">
          <span className="w-14 shrink-0">تدوير</span>
          <input
            type="range"
            min={-180}
            max={180}
            value={rotation}
            className="w-full accent-white"
            onChange={(e) => {
              const deg = Number(e.target.value);
              setRotation(deg);
              ctrl.current.rot = (deg * Math.PI) / 180;
              applyRef.current();
            }}
          />
        </label>
        <label className="flex items-center gap-3 text-sm">
          <span className="w-14 shrink-0">الحجم</span>
          <input
            type="range"
            min={30}
            max={300}
            value={scale}
            className="w-full accent-white"
            onChange={(e) => {
              const v = Number(e.target.value);
              setScale(v);
              ctrl.current.scale = v / 100;
              applyRef.current();
            }}
          />
        </label>
        <button
          type="button"
          disabled={!ready}
          onClick={async () => {
            const blob = await captureRef.current?.();
            if (blob) onCapture(blob);
          }}
          className="mx-auto grid size-18 place-items-center rounded-full border-4 border-white bg-white/20 disabled:opacity-40"
          aria-label="التقاط صورة"
        >
          <Camera className="size-7" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
