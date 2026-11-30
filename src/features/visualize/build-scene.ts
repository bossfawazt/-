import type * as THREE_NS from "three";
import { layoutBounds, type Box } from "./layout";

type Three = typeof THREE_NS;

/**
 * يبني مجموعة three.js من قطع التخطيط. المجموعة متمركزة أفقياً حول الأصل
 * وقاعدتها على y=0 (مناسبة للوضع على الأرضية في الواقع المعزز). المقياس حقيقي بالمتر.
 */
export function buildKitchenGroup(THREE: Three, boxes: Box[]): THREE_NS.Group {
  const group = new THREE.Group();
  group.name = "kitchen";
  const materials = new Map<string, THREE_NS.MeshStandardMaterial>();
  const geometry = new THREE.BoxGeometry(1, 1, 1);

  for (const b of boxes) {
    const key = `${b.color}|${b.metalness ?? 0}|${b.roughness ?? 0.6}|${b.emissive ? 1 : 0}`;
    let mat = materials.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: b.color,
        metalness: b.metalness ?? 0,
        roughness: b.roughness ?? 0.6,
        emissive: b.emissive ? new THREE.Color(b.color) : new THREE.Color(0x000000),
        emissiveIntensity: b.emissive ? 1.2 : 0,
      });
      materials.set(key, mat);
    }
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.scale.set(b.size[0], b.size[1], b.size[2]);
    mesh.position.set(b.position[0], b.position[1], b.position[2]);
    mesh.castShadow = b.kind !== "light";
    mesh.receiveShadow = true;
    mesh.name = b.label ?? b.kind;
    group.add(mesh);
  }

  const { center, min } = layoutBounds(boxes);
  group.children.forEach((c) => c.position.set(c.position.x - center[0], c.position.y - min[1], c.position.z - center[2]));
  return group;
}

/** أرضية وجدران خفيفة للعرض ثلاثي الأبعاد (لا تُستخدم في الواقع المعزز) */
export function buildRoomShell(THREE: Three, boxes: Box[], ceiling = 2.8): THREE_NS.Group {
  const shell = new THREE.Group();
  const { size } = layoutBounds(boxes);
  const w = Math.max(size[0], 2) + 1;
  const d = Math.max(size[2], 2) + 1.2;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(w + 2, d + 2),
    new THREE.MeshStandardMaterial({ color: "#d8ccb9", roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  shell.add(floor);
  const wallMat = new THREE.MeshStandardMaterial({ color: "#eee7dc", roughness: 0.95, side: THREE.DoubleSide });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w + 2, ceiling), wallMat);
  // الجدار الخلفي خلف الصف أ مباشرة (النموذج متمركز حول الأصل)
  back.position.set(0, ceiling / 2, -size[2] / 2);
  back.receiveShadow = true;
  shell.add(back);
  return shell;
}

export function disposeObject(obj: THREE_NS.Object3D) {
  obj.traverse((o) => {
    const mesh = o as THREE_NS.Mesh;
    mesh.geometry?.dispose?.();
    const m = mesh.material as THREE_NS.Material | THREE_NS.Material[] | undefined;
    if (Array.isArray(m)) m.forEach((x) => x.dispose());
    else m?.dispose?.();
  });
}
