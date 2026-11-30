"use client";

import { useEffect, useRef, useState } from "react";
import type { Box } from "./layout";

/** عرض ثلاثي الأبعاد قابل للتدوير والتكبير بالإصبع أو الفأرة */
export function KitchenViewer({ boxes, ceilingM, className }: { boxes: Box[]; ceilingM?: number; className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      try {
        const THREE = await import("three");
        const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
        const { buildKitchenGroup, buildRoomShell, disposeObject } = await import("./build-scene");
        if (disposed) return;

        const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        host.appendChild(renderer.domElement);
        renderer.domElement.style.touchAction = "none";

        const scene = new THREE.Scene();
        scene.background = new THREE.Color("#f3efe7");
        const kitchen = buildKitchenGroup(THREE, boxes);
        const shell = buildRoomShell(THREE, boxes, ceilingM);
        scene.add(shell, kitchen);

        scene.add(new THREE.HemisphereLight(0xffffff, 0xd8ccb9, 1.6));
        const sun = new THREE.DirectionalLight(0xffffff, 1.6);
        sun.position.set(2.5, 4, 4);
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        scene.add(sun);

        const box3 = new THREE.Box3().setFromObject(kitchen);
        const size = box3.getSize(new THREE.Vector3());
        const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 50);
        const dist = Math.max(size.x, size.z) * 1.35 + 1.2;
        camera.position.set(dist * 0.35, Math.max(size.y * 0.9, 1.6), dist);
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.target.set(0, size.y * 0.45, 0);
        controls.enableDamping = true;
        controls.maxPolarAngle = Math.PI / 2 - 0.05;
        controls.minDistance = 1;
        controls.maxDistance = 12;

        const resize = () => {
          const w = host.clientWidth;
          const h = host.clientHeight;
          renderer.setSize(w, h, false);
          renderer.domElement.style.width = "100%";
          renderer.domElement.style.height = "100%";
          camera.aspect = w / Math.max(h, 1);
          camera.updateProjectionMatrix();
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(host);
        renderer.setAnimationLoop(() => {
          controls.update();
          renderer.render(scene, camera);
        });
        setStatus("ready");

        cleanup = () => {
          ro.disconnect();
          renderer.setAnimationLoop(null);
          controls.dispose();
          disposeObject(scene);
          renderer.dispose();
          renderer.domElement.remove();
        };
      } catch {
        if (!disposed) setStatus("error");
      }
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [boxes, ceilingM]);

  return (
    <div className={className}>
      <div ref={hostRef} className="relative h-full w-full overflow-hidden rounded-2xl" data-testid="kitchen-viewer">
        {status === "loading" ? (
          <p className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">جارٍ تجهيز النموذج…</p>
        ) : null}
        {status === "error" ? (
          <p className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-muted-foreground">
            تعذر عرض النموذج ثلاثي الأبعاد على هذا الجهاز.
          </p>
        ) : null}
      </div>
    </div>
  );
}
