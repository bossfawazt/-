import type { Metadata } from "next";
import Link from "next/link";
import { MeasurementsForm, type MeasurementsFormValues } from "@/features/projects/measurements/measurements-form";
import { POINT_KINDS, type KitchenShape, type Wall } from "@/features/projects/measurements/schema";
import { getOwnedProject } from "@/features/projects/queries";
import { WizardSteps } from "@/features/projects/wizard-steps";

export const metadata: Metadata = { title: "مقاسات المطبخ" };

type StoredPoint = { wall?: Wall; offset_cm?: number; width_cm?: number; note?: string };
const str = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(Number(n)));

export default async function MeasurementsStepPage({ params }: PageProps<"/account/projects/[projectId]/measurements">) {
  const { projectId } = await params;
  const { project, supabase } = await getOwnedProject(projectId, `/account/projects/${projectId}/measurements`);

  const { data: m } = await supabase
    .from("room_measurements")
    .select("*")
    .eq("project_id", projectId)
    .eq("source", "customer")
    .maybeSingle();

  const initial: MeasurementsFormValues = {
    kitchen_shape: (m?.kitchen_shape ?? "l_shape") as KitchenShape,
    wall_a_cm: str(m?.wall_a_cm),
    wall_b_cm: str(m?.wall_b_cm),
    wall_c_cm: str(m?.wall_c_cm),
    ceiling_height_cm: str(m?.ceiling_height_cm),
    window_sill_height_cm: str(m?.window_sill_height_cm),
    notes: m?.notes ?? "",
    ...(Object.fromEntries(
      POINT_KINDS.map((k) => [
        k,
        ((m?.[k] as StoredPoint[] | undefined) ?? []).map((p) => ({
          wall: p.wall ?? "a",
          offset_cm: str(p.offset_cm),
          width_cm: str(p.width_cm),
          note: p.note ?? "",
        })),
      ]),
    ) as Pick<MeasurementsFormValues, (typeof POINT_KINDS)[number]>),
  };

  return (
    <div className="container-page max-w-5xl py-8 sm:py-12">
      <Link href={`/account/projects/${projectId}`} className="text-sm text-muted-foreground hover:text-foreground">
        → {project.name}
      </Link>
      <div className="mt-4">
        <WizardSteps current={3} />
      </div>
      <div className="mt-8">
        <p className="eyebrow">الخطوة 3</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">مقاسات المطبخ</h1>
        <p className="mt-2 text-muted-foreground">
          اختر شكل المطبخ وأدخل أطوال الجدران. على جوالات أندرويد يمكنك القياس بالكاميرا من زر المسطرة.
        </p>
      </div>
      <div className="mt-8">
        <MeasurementsForm projectId={projectId} initial={initial} />
      </div>
    </div>
  );
}
