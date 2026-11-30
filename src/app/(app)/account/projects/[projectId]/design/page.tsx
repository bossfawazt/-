import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DesignForm } from "@/features/projects/design/design-form";
import { loadCurrentDesign, loadDesignCatalog, toDesignValues } from "@/features/projects/design/queries";
import { getOwnedProject } from "@/features/projects/queries";
import { WizardSteps } from "@/features/projects/wizard-steps";

export const metadata: Metadata = { title: "اختيار التصميم" };

export default async function DesignStepPage({ params }: PageProps<"/account/projects/[projectId]/design">) {
  const { projectId } = await params;
  const { project, supabase } = await getOwnedProject(projectId, `/account/projects/${projectId}/design`);
  if (project.current_step < 4) redirect(`/account/projects/${projectId}`);

  const [catalog, design] = await Promise.all([loadDesignCatalog(supabase), loadCurrentDesign(supabase, projectId)]);

  return (
    <div className="container-page max-w-4xl py-8 sm:py-12">
      <Link href={`/account/projects/${projectId}`} className="text-sm text-muted-foreground hover:text-foreground">
        → {project.name}
      </Link>
      <div className="mt-4">
        <WizardSteps current={4} />
      </div>
      <div className="mt-8">
        <p className="eyebrow">الخطوة 4</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">اختيار التصميم</h1>
        <p className="mt-2 text-muted-foreground">اختر النمط والألوان والخامات والأجهزة. يمكنك تعديلها لاحقاً في أي وقت.</p>
      </div>
      <div className="mt-8">
        <DesignForm projectId={projectId} catalog={catalog} initial={toDesignValues(design)} />
      </div>
    </div>
  );
}
