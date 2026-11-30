import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { loadCurrentDesign } from "@/features/projects/design/queries";
import { getOwnedProject } from "@/features/projects/queries";
import { WizardSteps } from "@/features/projects/wizard-steps";
import { COUNTERTOP_KEYS, STYLE_KEYS, type CountertopKey, type KitchenSpec, type StyleKey } from "@/features/visualize/layout";
import { VisualizeClient, type SnapshotView } from "@/features/visualize/visualize-client";

export const metadata: Metadata = { title: "تصور المطبخ" };

/** لون الخزائن: من اللون المختار، أو لون محايد إن كان اللون مخصصاً نصياً */
const FALLBACK_COLOR = "#e9e1d3";

export default async function VisualizeStepPage({ params }: PageProps<"/account/projects/[projectId]/visualize">) {
  const { projectId } = await params;
  const { profile, project, supabase } = await getOwnedProject(projectId, `/account/projects/${projectId}/visualize`);
  if (project.current_step < 5) redirect(`/account/projects/${projectId}`);

  const [{ data: m }, design, { data: snaps }] = await Promise.all([
    supabase.from("room_measurements").select("*").eq("project_id", projectId).eq("source", "customer").maybeSingle(),
    loadCurrentDesign(supabase, projectId),
    supabase
      .from("generated_designs")
      .select("id, storage_path, created_at")
      .eq("project_id", projectId)
      .eq("provider", "ar_snapshot")
      .order("created_at", { ascending: false }),
  ]);
  if (!m) redirect(`/account/projects/${projectId}/measurements`);
  if (!design) redirect(`/account/projects/${projectId}/design`);

  const styleKey = design.session.style?.key;
  const counterKey = design.session.countertop?.key;
  const spec: KitchenSpec = {
    shape: m.kitchen_shape,
    wallsCm: { a: m.wall_a_cm ?? undefined, b: m.wall_b_cm ?? undefined, c: m.wall_c_cm ?? undefined },
    ceilingCm: m.ceiling_height_cm ?? undefined,
    style: (STYLE_KEYS.includes(styleKey as StyleKey) ? styleKey : "modern") as StyleKey,
    cabinetColor: design.session.color?.hex_color ?? FALLBACK_COLOR,
    countertop: (COUNTERTOP_KEYS.includes(counterKey as CountertopKey) ? counterKey : "quartz") as CountertopKey,
    appliances: design.appliances.map((a) => a.key),
    addons: design.addons.map((a) => a.key),
  };

  const paths = (snaps ?? []).flatMap((s) => (s.storage_path ? [s.storage_path] : []));
  const { data: signed } = paths.length
    ? await supabase.storage.from("generated-designs").createSignedUrls(paths, 60 * 60)
    : { data: [] };
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const snapshots: SnapshotView[] = (snaps ?? []).map((s) => ({
    id: s.id,
    url: s.storage_path ? (urls.get(s.storage_path) ?? null) : null,
    createdAt: s.created_at,
  }));

  return (
    <div className="container-page max-w-4xl py-8 sm:py-12">
      <Link href={`/account/projects/${projectId}`} className="text-sm text-muted-foreground hover:text-foreground">
        → {project.name}
      </Link>
      <div className="mt-4">
        <WizardSteps current={5} />
      </div>
      <div className="mt-8">
        <p className="eyebrow">الخطوة 5</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">تصور مطبخك</h1>
        <p className="mt-2 text-muted-foreground">
          شاهد نموذجاً ثلاثي الأبعاد لمطبخك، واعرضه في غرفتك بالواقع المعزز، والتقط صورة تحفظها في مشروعك.
        </p>
      </div>

      <div className="mt-8">
        <VisualizeClient projectId={projectId} customerId={profile.id} spec={spec} snapshots={snapshots} />
      </div>

      <section className="mt-10 flex gap-3 rounded-2xl border border-border bg-card p-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-walnut">
          <Sparkles className="size-5" aria-hidden />
        </span>
        <div>
          <h2 className="font-semibold">التصور الواقعي بالذكاء الاصطناعي</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            توليد صورة واقعية لمطبخك من صورك يحتاج إعداد مزود الذكاء الاصطناعي، وسيتاح هنا عند تفعيله. لن نعرض صوراً
            توضيحية على أنها ناتج ذكاء اصطناعي.
          </p>
        </div>
      </section>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-between">
        <Link href={`/account/projects/${projectId}/design`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
          تعديل اختيارات التصميم
        </Link>
      </div>
    </div>
  );
}
