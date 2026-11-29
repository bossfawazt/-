import { cn } from "@/lib/utils";
import { POINT_KINDS, SHAPE_WALLS, type KitchenShape, type PointKind, type Wall } from "./schema";

const WALL_NAMES: Record<Wall, string> = { a: "أ", b: "ب", c: "ج" };
const POINT_COLORS: Record<PointKind, string> = {
  doors: "#8b6b4a",
  windows: "#4d6b80",
  water_points: "#3b82c4",
  electrical_points: "#c9a227",
  gas_points: "#c0532f",
};

type PlanPoint = { wall: Wall; offset_cm?: number; width_cm?: number };

/**
 * مخطط علوي توضيحي لشكل المطبخ: يُظهر الجدران المطلوبة وأسماءها ومواقع العناصر.
 * رسم مساعد للإدخال فقط — ليس مخططاً هندسياً.
 */
export function KitchenPlan({
  shape,
  walls,
  points,
  activeWall,
  className,
}: {
  shape: KitchenShape;
  walls: Partial<Record<Wall, number>>;
  points: Partial<Record<PointKind, PlanPoint[]>>;
  activeWall?: Wall | null;
  className?: string;
}) {
  const used = SHAPE_WALLS[shape];
  // أبعاد افتراضية للرسم عند غياب القياس
  const a = walls.a || 400;
  const b = walls.b || (shape === "parallel" ? a : 300);
  const c = walls.c || 300;
  const W = 320;
  const H = 240;
  const pad = 30;
  const scale = Math.min((W - pad * 2) / Math.max(a, 1), (H - pad * 2) / Math.max(shape === "u_shape" ? Math.max(b, c) : b, 1));
  const ax = a * scale;
  const bl = b * scale;
  const cl = c * scale;
  const x0 = (W - ax) / 2;
  const y0 = pad;

  // كل جدار: نقطة البداية والاتجاه (بالبكسل)
  const geom: Record<Wall, { x: number; y: number; dx: number; dy: number; len: number; cm: number }> = {
    a: { x: x0, y: y0, dx: 1, dy: 0, len: ax, cm: a },
    b:
      shape === "parallel"
        ? { x: x0, y: Math.min(y0 + bl, H - pad), dx: 1, dy: 0, len: Math.min(bl, ax * 1.2), cm: b }
        : { x: x0 + ax, y: y0, dx: 0, dy: 1, len: bl, cm: b },
    c: { x: x0, y: y0, dx: 0, dy: 1, len: cl, cm: c },
  };
  if (shape === "parallel") {
    geom.b = { x: x0, y: H - pad, dx: 1, dy: 0, len: Math.min(b * scale, W - pad * 2), cm: b };
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={cn("h-auto w-full", className)} role="img" aria-label="مخطط علوي توضيحي للمطبخ">
      <rect x="0" y="0" width={W} height={H} rx="16" fill="var(--ivory-deep)" />
      {used.map((w) => {
        const g = geom[w];
        const x2 = g.x + g.dx * g.len;
        const y2 = g.y + g.dy * g.len;
        const active = activeWall === w;
        // اسم الجدار داخل الغرفة بجانب الخط حتى لا يُقص عند الحواف
        const vertical = g.dy !== 0;
        const isRight = vertical && g.x > W / 2;
        const lx = vertical ? g.x + (isRight ? -12 : 12) : (g.x + x2) / 2;
        const ly = vertical ? (g.y + y2) / 2 + 4 : g.y + (g.y > H / 2 ? -12 : 22);
        // النص عربي (RTL): بداية النص = حافته اليمنى
        const anchor = vertical ? (isRight ? "start" : "end") : "middle";
        return (
          <g key={w}>
            <line x1={g.x} y1={g.y} x2={x2} y2={y2} stroke={active ? "var(--green)" : "#545a54"} strokeWidth={active ? 8 : 6} strokeLinecap="round" />
            <text
              x={lx}
              y={ly}
              textAnchor={anchor}
              direction="rtl"
              fontSize="13"
              fontWeight="700"
              fill={active ? "var(--green)" : "#1f2420"}
            >
              {walls[w] ? `${WALL_NAMES[w]} · ${walls[w]} سم` : WALL_NAMES[w]}
            </text>
          </g>
        );
      })}
      {shape === "island" ? (
        <rect x={x0 + ax * 0.15} y={y0 + bl * 0.55} width={ax * 0.4} height={Math.max(bl * 0.18, 18)} rx="4" fill="#d9cbb4" stroke="#8c877e" />
      ) : null}
      {POINT_KINDS.flatMap((kind) =>
        (points[kind] ?? []).map((p, i) => {
          if (!used.includes(p.wall) || p.offset_cm === undefined) return null;
          const g = geom[p.wall];
          const t = Math.min(Math.max(p.offset_cm / Math.max(g.cm, 1), 0), 1);
          const px = g.x + g.dx * g.len * t;
          const py = g.y + g.dy * g.len * t;
          const wpx = p.width_cm ? (p.width_cm / Math.max(g.cm, 1)) * g.len : 0;
          return wpx > 0 ? (
            <line
              key={`${kind}-${i}`}
              x1={px}
              y1={py}
              x2={px + g.dx * wpx}
              y2={py + g.dy * wpx}
              stroke={POINT_COLORS[kind]}
              strokeWidth="8"
              strokeLinecap="butt"
            />
          ) : (
            <circle key={`${kind}-${i}`} cx={px} cy={py} r="6" fill={POINT_COLORS[kind]} stroke="#fff" strokeWidth="2" />
          );
        }),
      )}
    </svg>
  );
}

export const PLAN_LEGEND = POINT_COLORS;
